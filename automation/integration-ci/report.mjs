// Turns jest --json output into a per-criterion report the QA coordinator can consume.
// Criteria are tagged in test titles as [AC03] (backend/security tasks) or [A01-AC05] (screen tasks).
import fs from 'node:fs';
const [input, output, sha, runId] = process.argv.slice(2);
let raw = null;
try { raw = JSON.parse(fs.readFileSync(input, 'utf8')); } catch { raw = null; }
const tests = [];
for (const file of raw?.testResults || []) {
  const rel = String(file.name || '').replace(/^.*\/backend\//, 'backend/');
  for (const a of file.assertionResults || []) {
    const title = [...(a.ancestorTitles || []), a.title].join(' › ');
    tests.push({ file: rel, title, status: a.status, criteria: [...new Set([...title.matchAll(/\[((?:[A-Z0-9]+-)?AC\d{2})\]/g)].map(m => m[1]))] });
  }
  if ((file.assertionResults || []).length === 0 && file.status === 'failed') tests.push({ file: rel, title: '(suite failed to load)', status: 'failed', criteria: [], message: String(file.message || '').slice(0, 500) });
}
const criteria = {};
for (const t of tests) for (const c of t.criteria) {
  const e = (criteria[c] ||= { passed: 0, failed: 0, skipped: 0, tests: [] });
  e[t.status === 'passed' ? 'passed' : t.status === 'failed' ? 'failed' : 'skipped']++;
  e.tests.push(t.title);
}
for (const e of Object.values(criteria)) e.status = e.failed ? 'fail' : e.passed ? 'pass' : 'not_run';
const smoke = tests.filter(t => t.title.startsWith('[CI-SMOKE]'));
const report = {
  contract: 'integration-ci-v1', head_sha: sha, run_id: Number(runId),
  environment: 'disposable_local_supabase',
  fixture_ok: smoke.length > 0 && smoke.every(t => t.status === 'passed'),
  totals: { tests: tests.length, passed: tests.filter(t => t.status === 'passed').length, failed: tests.filter(t => t.status === 'failed').length },
  criteria, tests,
};
fs.writeFileSync(output, JSON.stringify(report, null, 2));
const lines = ['## Integration CI (Supabase local)', '', 'Fixture: ' + (report.fixture_ok ? '✅' : '❌') + ` · tests ${report.totals.passed}/${report.totals.tests}`, ''];
if (Object.keys(criteria).length) { lines.push('| Critério | Resultado | Testes |', '|---|---|---|'); for (const [c, e] of Object.entries(criteria).sort()) lines.push(`| ${c} | ${e.status} | ${e.passed}✅ ${e.failed}❌ |`); }
else lines.push('_Nenhum teste marcado com critério (ex.: `[AC03]`)._');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
console.log('INTEGRATION_REPORT ' + JSON.stringify({ fixture_ok: report.fixture_ok, totals: report.totals, criteria: Object.fromEntries(Object.entries(criteria).map(([k, v]) => [k, v.status])) }));
