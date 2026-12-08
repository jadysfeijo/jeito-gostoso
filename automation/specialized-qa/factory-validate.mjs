import assert from 'node:assert/strict';
import fs from 'node:fs';
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,a)=>plain(x)&&Object.keys(x).every(k=>a.includes(k));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(x);
const checkText=x=>typeof x==='string'&&x.trim().length>0&&x.length<=500;
export function validateProposal(proposal, context, registry){
  const fail=reason=>({valid:false,reason});
  if(!keys(proposal,['version','task_id','executor','requests','limitations'])||proposal.version!==1||registry?.version!==1)return fail('invalid_contract');
  if(!context||!Array.isArray(context.requests)||!Array.isArray(context.criteria)||!id(context.task_id)||!/^[a-f0-9]{40}$/.test(context.head_sha||'')||!/^[a-f0-9]{64}$/.test(context.request_hash||'')||!Number.isSafeInteger(context.pr_number)||context.pr_number<1)return fail('invalid_context');
  const task=context.task_id.replace(/-v\d+-\d+-\d+$/,'');
  const executor=task.startsWith('SEC-')?'security_qa':task.startsWith('ANG-')?'frontend_qa':null;
  if(!executor||proposal.task_id!==context.task_id||proposal.executor!==executor)return fail('task_or_executor_mismatch');
  const suite=Object.hasOwn(registry.suites||{},task)?registry.suites[task]:null;
  if(suite&&suite.executor!==executor)return fail('registry_executor_mismatch');
  if(!Array.isArray(proposal.requests)||proposal.requests.length<1||proposal.requests.length>20||!Array.isArray(proposal.limitations)||proposal.limitations.length>20||!proposal.limitations.every(checkText))return fail('invalid_proposal_shape');
  const requested=new Set(context.requests.map(r=>r.criterion_id));
  const seen=new Set();
  for(const p of proposal.requests){
    if(!keys(p,['criterion_id','existing_checks','missing_checks','required_fixture','implementation_plan'])||!id(p.criterion_id)||!requested.has(p.criterion_id)||!context.criteria.some(c=>c.id===p.criterion_id&&c.status==='missing_evidence')||seen.has(p.criterion_id))return fail('unrequested_or_duplicate_criterion');
    seen.add(p.criterion_id);
    if(!Array.isArray(p.existing_checks)||new Set(p.existing_checks).size!==p.existing_checks.length||!p.existing_checks.every(k=>suite?.checks?.includes(k)))return fail('unknown_existing_check');
    const expected=context.requests.filter(r=>r.criterion_id===p.criterion_id).flatMap(r=>r.required_checks||[]);
    if(!Array.isArray(p.missing_checks)||p.missing_checks.length>40||!p.missing_checks.every(checkText)||new Set(expected).size!==expected.length||p.missing_checks.length!==expected.length||!expected.every((k,i)=>p.missing_checks[i]===k))return fail('requirements_omitted');
    if(!['isolated_browser','isolated_supabase','isolated_browser_supabase'].includes(p.required_fixture)||!Array.isArray(p.implementation_plan)||p.implementation_plan.length<1||p.implementation_plan.length>20||!p.implementation_plan.every(checkText))return fail('invalid_plan');
    if(executor==='security_qa'&&p.required_fixture!=='isolated_supabase')return fail('invalid_security_fixture');
  }
  if([...requested].some(k=>!seen.has(k)))return fail('missing_requested_criterion');
  // A proposal is planning data, never executable code or proof of coverage.
  return {valid:true,task_id:context.task_id,executor,request_hash:context.request_hash,head_sha:context.head_sha,pr_number:context.pr_number,proposal,execution_allowed:false,coverage_verified:false,requires_review:true};
}
if(process.argv[2]==='self-test'){
 const context={task_id:'ANG-X-v1-0-0',head_sha:'a'.repeat(40),request_hash:'b'.repeat(64),pr_number:1,criteria:[{id:'C1',status:'missing_evidence'}],requests:[{criterion_id:'C1',required_checks:['Real authenticated response']}]};
 const registry={version:1,suites:{'ANG-X':{executor:'frontend_qa',checks:['known']}}};
 const item={criterion_id:'C1',existing_checks:['known'],missing_checks:['Real authenticated response'],required_fixture:'isolated_browser_supabase',implementation_plan:['Check expected behavior using synthetic accounts']};
 const p={version:1,task_id:context.task_id,executor:'frontend_qa',requests:[item],limitations:[]};
 assert.equal(validateProposal(p,context,registry).valid,true);
 assert.equal(validateProposal(p,context,registry).execution_allowed,false);
 for(const bad of [{...p,executor:'security_qa'},{...p,code:'arbitrary'},{...p,requests:[{...item,criterion_id:'C2'}]},{...p,requests:[{...item,existing_checks:['invented']}]},{...p,requests:[{...item,missing_checks:[]}]},{...p,requests:[{...item,required_fixture:'production'}]},{...p,requests:[item,item]}])assert.equal(validateProposal(bad,context,registry).valid,false);
 const multi={...context,requests:[{criterion_id:'C1',required_checks:['Real authenticated response','Second isolated check']}]}; const m={...p,requests:[{...item,missing_checks:['Real authenticated response','Second isolated check']}]}; assert.equal(validateProposal(m,multi,registry).valid,true); assert.equal(validateProposal({...m,requests:[{...m.requests[0],missing_checks:['Second isolated check','Real authenticated response']}]},multi,registry).valid,false); assert.equal(validateProposal({...m,requests:[{...m.requests[0],missing_checks:[...m.requests[0].missing_checks,'Invented']}]},multi,registry).valid,false); console.log('12 proposal-validator assertions passed');
}else if(process.argv[2]==='validate'){
 const [proposal,context,registry]=process.argv.slice(3);const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const result=validateProposal(read(proposal),read(context),read(registry));console.log(JSON.stringify(result));if(!result.valid){console.error('QA_VALIDATION_REASON='+result.reason);process.exitCode=1;}
}
