// Playwright reporter: per-criterion report the QA coordinator reads from the App CI log (UI_REPORT line).
// Criteria are tagged in test titles, e.g. [A02-AC07]; [CI-SMOKE] tests prove the harness itself works.
import fs from 'node:fs';

export default class CriteriaReporter {
  tests = [];
  onTestEnd(test, result) {
    const title = test.titlePath().filter(Boolean).filter(s => !/\.m?[jt]s$/.test(s)).join(' › ');
    const status = result.status === 'passed' ? 'passed' : result.status === 'skipped' ? 'skipped' : 'failed';
    const file = 'frontend/' + test.location.file.replace(/^.*\/frontend\//, '');
    const message = status === 'failed' ? String(result.error?.message || '').replace(/\u001b\[[0-9;]*m/g, '').slice(0, 300) : undefined;
    this.tests.push({ file, title, status, message, criteria: [...new Set([...title.matchAll(/\[((?:[A-Z0-9]+-)*AC\d{2})\]/g)].map(m => m[1]))] });
  }
  onEnd() {
    const criteria = {};
    for (const t of this.tests) for (const c of t.criteria) {
      const e = (criteria[c] ||= { passed: 0, failed: 0, skipped: 0, tests: [] });
      e[t.status === 'passed' ? 'passed' : t.status === 'failed' ? 'failed' : 'skipped']++;
      e.tests.push(t.title + (t.message ? ' — ' + t.message : ''));
    }
    for (const e of Object.values(criteria)) e.status = e.failed ? 'fail' : e.passed ? 'pass' : 'not_run';
    const smoke = this.tests.filter(t => t.title.includes('[CI-SMOKE]'));
    const sha = process.env.UI_HEAD_SHA || '';
    const runId = Number(process.env.UI_RUN_ID || 0);
    const report = {
      contract: 'ui-ci-v1', head_sha: sha, run_id: runId, environment: 'headless_chromium_fixtures_and_mocked_backend',
      fixture_ok: smoke.length > 0 && smoke.every(t => t.status === 'passed'),
      totals: { tests: this.tests.length, passed: this.tests.filter(t => t.status === 'passed').length, failed: this.tests.filter(t => t.status === 'failed').length },
      criteria,
    };
    const lines = ['## UI tests (Chromium headless)', '', 'Harness: ' + (report.fixture_ok ? '✅' : '❌') + ` · tests ${report.totals.passed}/${report.totals.tests}`, ''];
    if (Object.keys(criteria).length) { lines.push('| Critério | Resultado | Testes |', '|---|---|---|'); for (const [c, e] of Object.entries(criteria).sort()) lines.push(`| ${c} | ${e.status} | ${e.passed}✅ ${e.failed}❌ |`); }
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
    const compact = { ...report, criteria: Object.fromEntries(Object.entries(criteria).map(([k, v]) => [k, { status: v.status, passed: v.passed, failed: v.failed, tests: v.tests.slice(0, 8).map(t => t.slice(0, 240)) }])) };
    console.log('UI_REPORT ' + JSON.stringify(compact));
  }
}
