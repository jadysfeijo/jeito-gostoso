"""Run the actual repair workflow's pre-push guard in disposable Git repositories."""
import os
import pathlib
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github/workflows/codex-repair.yml"

def command(root, *args, check=True):
    return subprocess.run(args, cwd=root, check=check, capture_output=True, text=True)

def write(root, name, text="fixture\n"):
    file = root / name
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(text, encoding="utf-8")
    return file

def guard_source():
    lines = WORKFLOW.read_text().splitlines()
    start = lines.index("      - name: Validate and push existing PR branch")
    finish = lines.index('          git diff --cached --name-only > /tmp/codex-repair-files.txt', start)
    begin = lines.index("          set -euo pipefail", start)
    return "\n".join(line[10:] for line in lines[begin:finish]) + "\n"

class RepairGuardTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="qa-evidence-")
        self.addCleanup(self.tmp.cleanup)
        self.root = pathlib.Path(self.tmp.name)
        command(self.root, "git", "init", "-q")
        for k, v in (("user.name", "QA"), ("user.email", "qa@example.test"), ("core.filemode", "true")):
            command(self.root, "git", "config", k, v)
        write(self.root, "backend/src/admin/service.spec.ts")
        write(self.root, "backend/src/admin/service.ts")
        write(self.root, "frontend/tests/list.test.mjs")
        write(self.root, "frontend/src/app.ts")
        write(self.root, "docs/contract.md")
        write(self.root, ".github/workflows/example.yml")
        command(self.root, "git", "add", ".")
        command(self.root, "git", "commit", "-qm", "fixture")
        self.sha = command(self.root, "git", "rev-parse", "HEAD").stdout.strip()

    def verify(self, expected, mode="evidence_only"):
        env = dict(os.environ, EXPECTED_SHA=self.sha, REPAIR_MODE=mode)
        result = subprocess.run(["bash", "-c", guard_source()], cwd=self.root, env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, expected, msg=result.stdout + result.stderr)
        self.assertEqual(command(self.root, "git", "rev-parse", "HEAD").stdout.strip(), self.sha)
        return result

    def test_add_backend_test(self):
        write(self.root, "backend/src/admin/empty.spec.ts")
        self.verify(True)

    def test_modify_backend_test(self):
        write(self.root, "backend/src/admin/service.spec.ts", "changed\n")
        self.verify(True)

    def test_add_frontend_test(self):
        write(self.root, "frontend/tests/nested/empty.test.mjs")
        self.verify(True)

    def test_modify_frontend_test(self):
        write(self.root, "frontend/tests/list.test.mjs", "changed\n")
        self.verify(True)

    def test_production_backend_denied(self):
        write(self.root, "backend/src/admin/service.ts", "changed\n")
        self.verify(False)

    def test_production_frontend_denied(self):
        write(self.root, "frontend/src/app.ts", "changed\n")
        self.verify(False)

    def test_mixed_test_and_production_denied(self):
        write(self.root, "backend/src/admin/service.spec.ts", "changed\n")
        write(self.root, "backend/src/admin/service.ts", "changed\n")
        self.verify(False)

    def test_documentation_denied(self):
        write(self.root, "docs/contract.md", "changed\n")
        self.verify(False)

    def test_prestaged_workflow_denied(self):
        write(self.root, ".github/workflows/example.yml", "changed\n")
        command(self.root, "git", "add", ".github")
        self.verify(False)

    def test_unstaged_workflow_denied(self):
        write(self.root, "backend/src/admin/service.spec.ts", "changed\n")
        write(self.root, ".github/workflows/example.yml", "changed\n")
        self.verify(False)

    def test_untracked_outside_scope_denied(self):
        write(self.root, "backend/src/admin/service.spec.ts", "changed\n")
        write(self.root, "outside.txt")
        self.verify(False)

    def test_deletion_denied(self):
        (self.root / "backend/src/admin/service.spec.ts").unlink()
        self.verify(False)

    def test_rename_denied(self):
        (self.root / "backend/src/admin/service.spec.ts").rename(self.root / "backend/src/admin/renamed.spec.ts")
        self.verify(False)

    def test_symlink_denied(self):
        (self.root / "backend/src/admin/linked.spec.ts").symlink_to("service.ts")
        self.verify(False)

    def test_executable_denied(self):
        write(self.root, "backend/src/admin/executable.spec.ts").chmod(0o755)
        self.verify(False)

    def test_empty_diff_denied(self):
        self.verify(False)

    def test_unexpected_commit_denied(self):
        write(self.root, "backend/src/admin/service.spec.ts", "changed\n")
        command(self.root, "git", "add", ".")
        command(self.root, "git", "commit", "-qm", "unexpected")
        env = dict(os.environ, EXPECTED_SHA=self.sha, REPAIR_MODE="evidence_only")
        result = subprocess.run(["bash", "-c", guard_source()], cwd=self.root, env=env, capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Unexpected commit", result.stdout + result.stderr)

    def test_bug_fix_scope_unchanged(self):
        write(self.root, "backend/src/admin/service.ts", "changed\n")
        self.verify(True, "bug_fix")

if __name__ == "__main__":
    unittest.main(verbosity=2)
