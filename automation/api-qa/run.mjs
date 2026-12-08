import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const registry = JSON.parse(fs.readFileSync(path.join(here, 'suites.json'), 'utf8'));
const mode = process.argv[2];
const task = process.env.QA_TASK || '';
const sha = process.env.QA_SHA || '';
const pr = Number(process.env.QA_PR);
const requestHash = process.env.QA_REQUEST_HASH || '';
const target = path.resolve(process.env.QA_TARGET || '.');
const reportPath = process.env.QA_REPORT || path.join(here, 'report.json');
const taskBase = task.replace(/-v\d+-\d+-\d+$/, '');
if (!/^[A-Za-z0-9_-]{1,60}-v\d+-\d+-\d+$/.test(task) || !/^[a-f0-9]{40}$/.test(sha) ||
    !Number.isSafeInteger(pr) || pr<1 || !/^(?:[a-f0-9]{64}|smoke)$/.test(requestHash)) throw Error('invalid request');
const suite = registry.suites[taskBase];
if (!suite) throw Error('no registered suite for task: '+taskBase);
const actual = spawnSync('git',['-C',target,'rev-parse','HEAD'],{encoding:'utf8'}).stdout?.trim();
if (actual!==sha) throw Error('target SHA mismatch');
function localURL(value, port) {
  const u=new URL(value);
  if (!['127.0.0.1','localhost'].includes(u.hostname)||u.port!==String(port)||u.protocol!=='http:') throw Error('non-local HTTP target');
  return u.origin;
}
const digest = input => createHash('sha256').update(input).digest('hex');
const fixtureId='10000000-0000-4000-8000-000000000001';
const inactiveId='10000000-0000-4000-8000-000000000002';
const profiles = new Set(['none','anon','nonadmin','anonymous','admin']);
function validateSuite(s) {
  if (!Array.isArray(s.tests)||!s.tests.length||s.tests.length>100||!Array.isArray(s.migrations)||s.migrations.length>50) throw Error('invalid suite');
  const ids=new Set();
  for(const t of s.tests){
    if(!/^[a-z0-9-]{1,100}$/.test(t.id)||ids.has(t.id)||!['api','rpc'].includes(t.target)||!profiles.has(t.profile)||!['GET','POST','PATCH','DELETE'].includes(t.method)||
      typeof t.path!=='string'||!/^\/[a-zA-Z0-9_/-]+$/.test(t.path)||t.path.includes('//')||t.path.includes('..')||(t.target==='rpc'&&!t.path.startsWith('/rest/v1/rpc/'))||
      !Array.isArray(t.statuses)||!t.statuses.length||t.statuses.some(x=>!Number.isInteger(x)||x<100||x>599)||!['employee-list','employee-array',undefined].includes(t.assert)) throw Error('invalid test manifest');
    ids.add(t.id);
  }
  if (s.fixture!=='employee-list'&&s.fixture!=='base') throw Error('unregistered fixture');
  for(const m of s.migrations) if(!/^backend\/sql\/[a-zA-Z0-9_-]+\.sql$/.test(m)) throw Error('invalid migration path');
}
validateSuite(suite);
if(mode==='validate'){console.log('Registered suite: '+taskBase+'; cases: '+suite.tests.length);process.exit(0);}
const dbURL=new URL(process.env.DB_URL||'');
if(!['127.0.0.1','localhost'].includes(dbURL.hostname)||dbURL.port!=='54322'||!['postgres:','postgresql:'].includes(dbURL.protocol))throw Error('non-local database rejected');
const supabase=localURL(process.env.API_URL,54321);
const api=localURL('http://127.0.0.1:3000',3000);
const anon=process.env.ANON_KEY;
const service=process.env.SERVICE_ROLE_KEY;
if(!anon||!service)throw Error('local auth keys unavailable');
function psql(sql,args=[]) {
  const r=spawnSync('psql',['--no-psqlrc','-v','ON_ERROR_STOP=1',dbURL.toString(),...args],{input:sql,encoding:'utf8',timeout:90000});
  if(r.status!==0)throw Error('local SQL execution failed');
}
if(mode==='migrate'){
  const applied=[];
  for(const name of fs.readdirSync(path.join(here,'baseline')).filter(x=>/^\d{14}_[a-z0-9_]+\.sql$/.test(x)).sort()){
    const content=fs.readFileSync(path.join(here,'baseline',name),'utf8'); psql(content);applied.push({file:name,sha256:digest(content)});
  }
  for(const name of suite.migrations){
    const file=path.join(target,name);
    if(fs.lstatSync(file).isSymbolicLink()||!fs.realpathSync(file).startsWith(target+path.sep))throw Error('migration path escaped');
    const content=fs.readFileSync(file,'utf8');psql(content);applied.push({file:name,sha256:digest(content)});
  }
  psql("NOTIFY pgrst, 'reload schema';");
  fs.writeFileSync(path.join(path.dirname(reportPath),'applied.json'),JSON.stringify(applied));
  process.exit(0);
}
if(mode!=='test')throw Error('unknown mode');
const checks=[];
const tokens={anon};

function collectCatalog(){
  // Only fixed, read-only catalog queries against the already validated local DB.
  const sql = `BEGIN READ ONLY;
SELECT json_build_object(
'functions', (SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schema,q.name,q.arguments),'[]'::json) FROM (
 SELECT n.nspname AS schema,p.proname AS name,pg_get_function_identity_arguments(p.oid) AS arguments,
 pg_get_function_result(p.oid) AS return_type,pg_get_userbyid(p.proowner) AS owner,p.prosecdef AS security_definer,
 p.proconfig AS settings,md5(pg_get_functiondef(p.oid)) AS definition_fingerprint,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') AS public_execute
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','jg_private') AND p.prokind='f') q),
'rls', (SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schema,q.name),'[]'::json) FROM (
 SELECT n.nspname AS schema,c.relname AS name,c.relrowsecurity AS enabled,c.relforcerowsecurity AS forced
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','jg_private') AND c.relkind IN ('r','p')) q),
'policies',(SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schemaname,q.tablename,q.policyname),'[]'::json) FROM (
 SELECT schemaname,tablename,policyname,permissive,roles,cmd,md5(qual) AS using_fingerprint,md5(with_check) AS check_fingerprint FROM pg_policies WHERE schemaname IN ('public','jg_private')) q)
);
ROLLBACK;`;
  const r=spawnSync('psql',['--no-psqlrc','-qAt','-v','ON_ERROR_STOP=1',dbURL.toString()],{input:sql,encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024});
  if(r.status!==0)throw Error('local catalog collection failed');
  const catalog=JSON.parse(r.stdout.trim());
  return {status:'collected',environment:'isolated_homologacao',head_sha:sha,request_hash:requestHash,catalog_sha256:digest(JSON.stringify(catalog)),catalog};
}

function writeReport(){
  const applied=JSON.parse(fs.readFileSync(path.join(path.dirname(reportPath),'applied.json'),'utf8'));
  let catalog_evidence;try{catalog_evidence=collectCatalog();}catch{catalog_evidence={status:'collection_failed'};}
  const result={contract_version:1,catalog_evidence,environment:'isolated_homologacao',task_id:task,pr_number:pr,head_sha:sha,request_hash:requestHash,suite:taskBase,registry_sha256:digest(JSON.stringify(suite)),applied_migrations:applied,checks,limitations:suite.limitations||[],passed:catalog_evidence.status==='collected'&&checks.length===suite.tests.length&&checks.every(x=>x.passed),created_at:new Date().toISOString()};
  fs.writeFileSync(reportPath,JSON.stringify(result,null,2));
  return result;
}
async function request(base,route,{method='GET',token,key,body}={}){
  const headers={};
  if(token)headers.Authorization='Bearer '+token;
  if(key)headers.apikey=key;
  if(body!==undefined)headers['Content-Type']='application/json';
  const r=await fetch(base+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(15000)});
  let data=null;try{data=await r.json()}catch{}
  return {status:r.status,data,noStore:/\bno-store\b/i.test(r.headers.get('cache-control')||'')};
}
async function createProfile(email){
  const password=randomUUID()+randomUUID();
  const created=await request(supabase,'/auth/v1/admin/users',{method:'POST',key:service,token:service,body:{email,password,email_confirm:true}});
  if(![200,201].includes(created.status))throw Error('synthetic user creation failed');
  const login=await request(supabase,'/auth/v1/token?grant_type=password',{method:'POST',key:anon,body:{email,password}});
  if(login.status!==200||typeof login.data?.access_token!=='string')throw Error('synthetic login failed');
  return login.data.access_token;
}
function employeeArray(data){
  if(!Array.isArray(data)||data.length<3)return false;
  const allowed=['active','displayName','hasPin','id','roles'];
  if(!data.every(x=>x&&Object.keys(x).sort().join(',')===allowed.join(',')&&typeof x.id==='string'&&typeof x.displayName==='string'&&typeof x.active==='boolean'&&typeof x.hasPin==='boolean'&&Array.isArray(x.roles)&&x.roles.every(r=>['administrator','stock_manager','operator'].includes(r))))return false;
  const a=data.find(x=>x.id===fixtureId),b=data.find(x=>x.id===inactiveId);
  return !!a&&a.active===true&&a.hasPin===true&&a.roles.length===2&&a.roles.includes('operator')&&a.roles.includes('stock_manager')&&!!b&&b.active===false&&b.hasPin===false&&b.roles.length===0;
}
try{
  tokens.admin=await createProfile('admin-qa@example.test');
  tokens.nonadmin=await createProfile('nonadmin-qa@example.test');
  const anonSession=await request(supabase,'/auth/v1/signup',{method:'POST',key:anon,body:{data:{}}});
  if(![200,201].includes(anonSession.status)||typeof anonSession.data?.access_token!=='string')throw Error('synthetic anonymous login failed');
  tokens.anonymous=anonSession.data.access_token;
  psql("SELECT jg_private.bootstrap_first_admin('admin-qa@example.test','QA administrator');");
  if(suite.fixture==='employee-list'){
    psql("INSERT INTO public.employees(id,display_name,active) VALUES ('"+fixtureId+"','QA multi-role',true),('"+inactiveId+"','QA inactive',false); INSERT INTO public.employee_roles(employee_id,role) VALUES ('"+fixtureId+"','operator'),('"+fixtureId+"','stock_manager'); INSERT INTO jg_private.employee_credentials(employee_id,encoded_hash,algorithm,parameters,pepper_version,credential_version) VALUES ('"+fixtureId+"','QA-NOT-A-REAL-CREDENTIAL-NONUSABLE','pbkdf2-sha256','{}',1,1);");
  }
  for(const t of suite.tests){
    let observed=null,passed=false,reason=null;
    try{
      const r=await request(t.target==='api'?api:supabase,t.path,{method:t.method,body:t.body,token:tokens[t.profile],key:t.target==='rpc'?anon:undefined});
      observed=r.status;passed=t.statuses.includes(r.status);
      if(t.noStore)passed=passed&&r.noStore;
      if(t.assert==='employee-list')passed=passed&&r.data&&Object.keys(r.data).join(',')==='items'&&employeeArray(r.data.items);
      if(t.assert==='employee-array')passed=passed&&employeeArray(r.data);
      if(!passed)reason='status_or_contract_mismatch';
    }catch{reason='request_failed';}
    checks.push({id:t.id,profile:t.profile,target:t.target,expected_statuses:t.statuses,observed_status:observed,passed:!!passed,reason});
    console.log(t.id+': '+(passed?'PASS':'FAIL')+' ('+(observed??'no response')+')');
  }
}catch{checks.push({id:'prepare-fixtures',passed:false,reason:'synthetic auth or fixture preparation failed'});}
const report=writeReport();
if(!report.passed)process.exitCode=1;
