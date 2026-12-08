import fs from 'node:fs';
import assert from 'node:assert/strict';
export function validateReport(report, expected, registry) {
  const fail = reason => ({verified:false,passed:false,reason,covered_criteria:[]});
  if (!report || !expected || registry?.version !== 1) return fail('invalid_contract');
  if (!/^[a-f0-9]{40}$/.test(expected.head_sha || '') || !/^[a-f0-9]{64}$/.test(expected.request_hash || '') || !Number.isSafeInteger(expected.pr_number) || expected.pr_number < 1 || !/^[A-Z0-9-]+-v\d+-\d+-\d+$/.test(expected.task_id || '')) return fail('invalid_expected_binding');
  const task = expected.task_id.replace(/-v\d+-\d+-\d+$/, '');
  const suite = Object.hasOwn(registry.suites || {},task) ? registry.suites[task] : null;
  if (!suite || report.contract_version !== 1 || report.executor !== suite.executor || report.environment !== suite.environment) return fail('suite_mismatch');
  for (const key of ['task_id','pr_number','head_sha','request_hash']) if (report[key] !== expected[key]) return fail('binding_mismatch_'+key);
  if (report.passed !== true || !Array.isArray(report.checks) || !Array.isArray(suite.checks) || suite.checks.length < 1 || report.checks.length !== suite.checks.length || new Set(suite.checks).size !== suite.checks.length || !suite.checks.every(id=>report.checks.filter(c=>c.id===id&&c.passed===true).length===1)) return fail('checks_incomplete_or_failed');
  const covered = Object.entries(suite.coverage||{}).filter(([id,c])=>c.status==='complete'&&Array.isArray(c.checks)&&c.checks.length>0&&c.checks.every(k=>suite.checks.includes(k))).map(([id])=>id);
  return {verified:true,passed:true,covered_criteria:covered,partial_criteria:Object.entries(suite.coverage||{}).filter(([,c])=>c.status==='partial').map(([id])=>id),approval_allowed:false,requires_independent_qa:true};
}
if(process.argv[2]==='self-test'){
 const hash='a'.repeat(64),head='b'.repeat(40);
 const expected={task_id:'ANG-X-v1-0-0',pr_number:1,head_sha:head,request_hash:hash};
 const registry={version:1,suites:{'ANG-X':{executor:'frontend_qa',environment:'isolated_browser',checks:['a','b'],coverage:{C1:{status:'complete',checks:['a']},C2:{status:'partial',checks:['b']}}}}};
 const report={...expected,contract_version:1,executor:'frontend_qa',environment:'isolated_browser',passed:true,checks:[{id:'a',passed:true},{id:'b',passed:true}]};
 const ok=validateReport(report,expected,registry);
 assert.equal(ok.verified,true);assert.deepEqual(ok.covered_criteria,['C1']);assert.equal(ok.approval_allowed,false);
 for(const bad of [{...report,head_sha:'c'.repeat(40)},{...report,request_hash:'smoke'},{...report,passed:false},{...report,checks:[report.checks[0]]},{...report,checks:[report.checks[0],report.checks[0]]},{...report,environment:'production'}])assert.equal(validateReport(bad,expected,registry).verified,false);
 console.log('report-validator self-test passed');
}else if(process.argv[2]==='validate'){
 const [reportPath,expectedPath,registryPath]=process.argv.slice(3);
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const result=validateReport(read(reportPath),read(expectedPath),read(registryPath));console.log(JSON.stringify(result));if(!result.verified)process.exitCode=1;
}
