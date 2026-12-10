#!/usr/bin/env bash
# Runs the checks Codex cannot run inside its sandbox (browser UI tests need a local port)
# against the working tree it just produced. Called by codex-task/codex-repair between
# Codex rounds; the output is fed back to Codex so it fixes real failures instead of guessing.
# Usage: codex-self-check.sh <task_id>   (exit 0 = all checks passed)
# Runs with a minimal environment: no tokens or API keys reach code written by the model.
set -uo pipefail
task="${1:?task id}"
root="$(git rev-parse --show-toplevel)"
cd "$root"
fail=0
changed="$( (git diff --name-only HEAD; git ls-files --others --exclude-standard) | sort -u)"
deps() { # install dependencies outside the sandbox when the job has not done it yet
  [ -d "$1/node_modules" ] || (cd "$1" && npm install --no-audit --no-fund --no-package-lock >/dev/null 2>&1) || echo "### could not install $1 dependencies"
}
step() { # step <dir> <label> <command...>
  local dir="$1" label="$2"; shift 2
  echo "### $label"
  if ! (cd "$dir" && env -i PATH="$PATH" HOME="$HOME" CI=1 ${PLAYWRIGHT_BROWSERS_PATH:+PLAYWRIGHT_BROWSERS_PATH="$PLAYWRIGHT_BROWSERS_PATH"} "$@" 2>&1 | tail -n 150); then fail=1; echo "### FAILED: $label"; fi
}
ui_task=0
[[ "$task" =~ ^(ANG|QA)- && "$task" != QA-M1-E2E* ]] && ui_task=1
if [ "$ui_task" = 1 ] || grep -q '^frontend/' <<<"$changed"; then
  deps frontend
  step frontend "frontend typecheck" npm run typecheck
  step frontend "frontend unit tests" npm test
  step frontend "frontend build" npm run build
  if [ "$ui_task" = 1 ] && node -e "process.exit(require('./frontend/package.json').scripts?.['test:ui'] ? 0 : 1)"; then
    step frontend "frontend UI tests (Playwright, headless Chromium)" npm run test:ui -- --reporter=line
  fi
fi
backend_task=0
[[ "$task" =~ ^(API|SEC|DB|LIB)- ]] && backend_task=1
if [ "$backend_task" = 1 ] || grep -q '^backend/' <<<"$changed"; then
  deps backend
  step backend "backend typecheck" npm run typecheck
  step backend "backend unit tests" npm test
  # Real database/HTTP behaviour (RLS, SQL functions, PIN flow): the script sanitizes its own environment.
  if ! bash automation/ci/codex-integration-check.sh; then fail=1; fi
fi
exit "$fail"
