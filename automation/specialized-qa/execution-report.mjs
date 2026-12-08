import fs from 'node:fs';import assert from 'node:assert/strict';
export function report(review,proposal,data,exitCode){
 assert.equal(review.review_approved,true);assert.equal(review.executed,false);assert.equal(review.approval_allowed,false);
 for(const k of ['task_id','request_hash'])assert.equal(review[k],proposal[k]);
 assert.equal(review.target_sha,proposal.head_sha);assert.equal(review.target_pr,proposal.pr_number);
 const expected=proposal.proposal.requests.flatMap(r=>r.missing_checks.map((description,index)=>({criterion_id:r.criterion_id,index,description})));
 const checks=[];let valid=false;
 if(data&&Object.keys(data).length===1&&Array.isArray(data.checks)&&data.checks.length===expected.length){
  valid=expected.every(x=>{const matches=data.checks.filter(c=>c.criterion_id===x.criterion_id&&c.index===x.index);if(matches.length!==1||typeof matches[0].passed!=='boolean'||Object.keys(matches[0]).sort().join(',')!=='criterion_id,index,passed')return false;checks.push({...x,passed:matches[0].passed});return true;});
 }
 valid=valid&&checks.length>0&&(exitCode===0&&checks.every(c=>c.passed)||exitCode===1&&checks.some(c=>!c.passed));
 return {...review,contract_version:3,execution_mode:'isolated_functional',executed:true,exit_code:exitCode,passed:valid&&exitCode===0&&checks.every(c=>c.passed),checks:valid?checks:[],coverage_verified:false,approval_allowed:false,cleanup_verified:false,status:valid?'candidate_evidence':'invalid_candidate_report',limitations:['Candidate observations require independent application QA; no automatic approval.']};
}
if(process.argv[2]==='self-test'){const r={review_approved:true,executed:false,approval_allowed:false,task_id:'T',request_hash:'H',target_sha:'S',target_pr:1};const p={task_id:'T',request_hash:'H',head_sha:'S',pr_number:1,proposal:{requests:[{criterion_id:'C',missing_checks:['check']}]}};assert.equal(report(r,p,{checks:[{criterion_id:'C',index:0,passed:true}]},0).passed,true);assert.equal(report(r,p,{checks:[]},0).passed,false);assert.equal(report(r,p,{checks:[{criterion_id:'C',index:0,passed:true}]},1).passed,false);assert.equal(report(r,p,null,0).approval_allowed,false);const multi={...p,proposal:{requests:[{criterion_id:'C',missing_checks:['a','b']},{criterion_id:'D',missing_checks:['c']}]}};const mixed={checks:[{criterion_id:'C',index:0,passed:true},{criterion_id:'C',index:1,passed:false},{criterion_id:'D',index:0,passed:true}]};assert.equal(report(r,multi,mixed,1).status,'candidate_evidence');assert.equal(report(r,multi,mixed,1).checks.length,3);assert.equal(report(r,multi,mixed,0).status,'invalid_candidate_report');assert.equal(report(r,multi,mixed,124).status,'invalid_candidate_report');console.log('functional report contract passed');process.exit(0);}
const [,,r,p,o,code,out]=process.argv;const read=x=>JSON.parse(fs.readFileSync(x,'utf8'));let d=null;try{if(fs.statSync(o).size<=262144)d=read(o);}catch{}fs.writeFileSync(out,JSON.stringify(report(read(r),read(p),d,Number(code))));
