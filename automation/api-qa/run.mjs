import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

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
const stages = new Set(['live','empty-db','controlled-empty']);
const profiles = new Set(['none','anon','nonadmin','anonymous','admin']);
function validateSuite(s) {
  if (!Array.isArray(s.tests)||!s.tests.length||s.tests.length>100||!Array.isArray(s.migrations)||s.migrations.length>50) throw Error('invalid suite');
  const ids=new Set();
  for(const t of s.tests){
    if(!/^[a-z0-9-]{1,100}$/.test(t.id)||ids.has(t.id)||!['api','rpc'].includes(t.target)||!profiles.has(t.profile)||!['GET','POST','PATCH','DELETE'].includes(t.method)||
      typeof t.path!=='string'||!/^\/[a-zA-Z0-9_/-]+$/.test(t.path)||t.path.includes('//')||t.path.includes('..')||(t.target==='rpc'&&!t.path.startsWith('/rest/v1/rpc/'))||
      !Array.isArray(t.statuses)||!t.statuses.length||t.statuses.some(x=>!Number.isInteger(x)||x<100||x>599)||!['employee-list','employee-array','json-equals',undefined].includes(t.assert)) throw Error('invalid test manifest');
    if(!stages.has(t.stage||'live')||((t.stage==='empty-db'||t.stage==='controlled-empty')&&(s.fixture!=='employee-list'||t.target!=='api'||t.profile!=='admin'||t.method!=='GET'||t.path!=='/admin/employees')))throw Error('invalid test stage');
    if(t.assert==='json-equals'&&(!Object.hasOwn(t,'expected')||JSON.stringify(t.expected).length>8192))throw Error('invalid expected JSON');
    if(t.body!==undefined&&JSON.stringify(t.body).length>8192)throw Error('request JSON too large');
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

function localQuery(sql) {
  const r=spawnSync('psql',['--no-psqlrc','-qAt','-v','ON_ERROR_STOP=1',dbURL.toString()],{input:sql,encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024});
  if(r.status!==0)throw Error('local read-only catalog query failed');
  return JSON.parse(r.stdout.trim());
}
// The source bodies are used only inside the disposable runner for exact
// comparison against applied files. They are never placed in a report or log.
function snapshotFunctions(){
  return localQuery(`BEGIN READ ONLY;
SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schema,q.name,q.arguments),'[]'::json) FROM (
 SELECT n.nspname AS schema,p.proname AS name,pg_get_function_identity_arguments(p.oid) AS arguments,
 p.prosrc AS body,encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') AS definition_sha256,
 encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') AS body_sha256
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','jg_private') AND p.prokind='f') q;
ROLLBACK;`);
}
function gitBytes(repo,commit,relative,workingFile) {
  const object=spawnSync('git',['-C',repo,'rev-parse',commit+':'+relative],{encoding:'utf8'});
  const blob=object.stdout?.trim();
  if(object.status!==0||! /^[a-f0-9]{40}$/.test(blob))throw Error('migration Git object not resolved');
  const data=spawnSync('git',['-C',repo,'cat-file','blob',blob],{maxBuffer:4*1024*1024});
  const bytes=fs.readFileSync(workingFile);
  if(data.status!==0||!Buffer.isBuffer(data.stdout)||!data.stdout.equals(bytes))throw Error('migration file differs from verified Git blob');
  return {blob,bytes};
}
const functionKey=f=>JSON.stringify([f.schema,f.name,f.arguments]);
function applyVerifiedMigration(repo,commit,relative,workingFile,reportedName,source){
  const {blob,bytes}=gitBytes(repo,commit,relative,workingFile);
  const content=bytes.toString('utf8');
  if(!Buffer.from(content,'utf8').equals(bytes))throw Error('migration is not valid UTF-8');
  const before=new Map(snapshotFunctions().map(f=>[functionKey(f),f]));
  psql(content);
  const applied_at=new Date().toISOString();
  const after=snapshotFunctions();
  const changes=after.filter(f=>before.get(functionKey(f))?.definition_sha256!==f.definition_sha256).map(f=>{
    // Dollar-quoted source body equality, not a claim that pg_get_functiondef
    // reproduces the original migration file formatting.
    const bodyMatch=f.body.length>0&&Array.from(content.matchAll(/\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$/g)).some(m=>content.slice(m.index).startsWith(m[0]+f.body+m[0]));
    return {schema:f.schema,name:f.name,arguments:f.arguments,definition_sha256:f.definition_sha256,body_sha256:f.body_sha256,source_body_match:bodyMatch,previous_definition_sha256:before.get(functionKey(f))?.definition_sha256||null};
  });
  return {file:reportedName,source,source_commit_sha:commit,git_blob_sha:blob,sha256:digest(bytes),applied_at,function_changes:changes};
}
if(mode==='migrate'){
  const applied=[];
  const controlRepo=path.resolve(here,'../..');
  const ctl=spawnSync('git',['-C',controlRepo,'rev-parse','HEAD'],{encoding:'utf8'});
  const controlCommit=ctl.stdout?.trim();
  if(ctl.status!==0||! /^[a-f0-9]{40}$/.test(controlCommit))throw Error('control revision missing');
  for(const name of fs.readdirSync(path.join(here,'baseline')).filter(x=>/^\d{14}_[a-z0-9_]+\.sql$/.test(x)).sort()){
    applied.push(applyVerifiedMigration(controlRepo,controlCommit,'automation/api-qa/baseline/'+name,path.join(here,'baseline',name),name,'control_baseline'));
  }
  for(const name of suite.migrations){
    const file=path.join(target,name);
    if(fs.lstatSync(file).isSymbolicLink()||!fs.realpathSync(file).startsWith(target+path.sep))throw Error('migration path escaped');
    applied.push(applyVerifiedMigration(target,sha,name,file,name,'target_pr'));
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
 p.proconfig AS settings,l.lanname AS language,p.provolatile AS volatility,md5(pg_get_functiondef(p.oid)) AS definition_fingerprint,
 encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') AS definition_sha256,
 encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') AS body_sha256,
 (SELECT coalesce(json_agg(row_to_json(a) ORDER BY a.grantee,a.grantor,a.privilege),'[]'::json) FROM (SELECT CASE WHEN x.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END AS grantee,pg_get_userbyid(x.grantor) AS grantor,x.privilege_type AS privilege,x.is_grantable FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x) a) AS acl,
 (SELECT coalesce(json_agg(row_to_json(o) ORDER BY o.role),'[]'::json) FROM (SELECT pg_get_userbyid(owners.oid) AS role,has_function_privilege(owners.oid,p.oid,'EXECUTE') AS allowed FROM (SELECT DISTINCT p2.proowner AS oid FROM pg_proc p2 JOIN pg_namespace n2 ON n2.oid=p2.pronamespace WHERE n2.nspname IN ('public','jg_private') AND p2.prokind='f') owners) o) AS owner_execute_roles,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_role_execute,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') AS public_execute
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang WHERE n.nspname IN ('public','jg_private') AND p.prokind='f') q),
'rls', (SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schema,q.name),'[]'::json) FROM (
 SELECT n.nspname AS schema,c.relname AS name,c.relrowsecurity AS enabled,c.relforcerowsecurity AS forced
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','jg_private') AND c.relkind IN ('r','p')) q),
'table_grants',(SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schema,q.name,q.role,q.privilege),'[]'::json) FROM (
 SELECT n.nspname AS schema,c.relname AS name,r.role,v.privilege,
 CASE WHEN r.role='PUBLIC' THEN EXISTS(SELECT 1 FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee=0 AND a.privilege_type=v.privilege)
 ELSE has_table_privilege(r.role,c.oid,v.privilege) END AS allowed
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN (VALUES ('PUBLIC'),('anon'),('authenticated'),('service_role')) r(role)
 CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) v(privilege)
 WHERE n.nspname IN ('public','jg_private') AND c.relkind IN ('r','p')) q),
'columns',(SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schema,q.name,q.column),'[]'::json) FROM (
 SELECT table_schema AS schema,table_name AS name,column_name AS column,data_type AS type,is_nullable AS nullable FROM information_schema.columns WHERE table_schema IN ('public','jg_private')) q),
'policies',(SELECT coalesce(json_agg(row_to_json(q) ORDER BY q.schemaname,q.tablename,q.policyname),'[]'::json) FROM (
 SELECT schemaname,tablename,policyname,permissive,roles,cmd,md5(qual) AS using_fingerprint,md5(with_check) AS check_fingerprint FROM pg_policies WHERE schemaname IN ('public','jg_private')) q)
);
ROLLBACK;`;
  const r=spawnSync('psql',['--no-psqlrc','-qAt','-v','ON_ERROR_STOP=1',dbURL.toString()],{input:sql,encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024});
  if(r.status!==0)throw Error('local catalog collection failed');
  const catalog=JSON.parse(r.stdout.trim());
  return {status:'collected',catalog_contract_version:2,environment:'isolated_homologacao',head_sha:sha,request_hash:requestHash,catalog_sha256:digest(JSON.stringify(catalog)),catalog};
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
  let data=null,parsed=false;try{data=await r.json();parsed=true}catch{}
  return {status:r.status,data,parsed,noStore:/\bno-store\b/i.test(r.headers.get('cache-control')||'')};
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

function controlledEmpty(token) {
  // Separate test-only HTTP process in the disposable backend container.
  // Only the list RPC response is substituted; GoTrue and jg_is_admin are real.
  const script = `
const http=require('node:http');
const {NestFactory}=require('@nestjs/core');
const {AppModule}=require('/app/dist/app.module.js');
const token=${JSON.stringify(token)};
const upstream=new URL(process.env.SUPABASE_URL);
if(upstream.protocol!=='http:'||!['127.0.0.1','localhost'].includes(upstream.hostname)||upstream.port!=='54321')process.exit(2);
let app, proxy, authCalls=0, adminCalls=0, listCalls=0;
const bearer='Bearer '+token;
async function main(){
  proxy=http.createServer((req,res)=>{
    const route=new URL(req.url,'http://127.0.0.1');
    const realAuth=req.method==='GET'&&route.pathname==='/auth/v1/user';
    const realAdmin=req.method==='POST'&&route.pathname==='/rest/v1/rpc/jg_is_admin';
    const simulatedList=req.method==='POST'&&route.pathname==='/rest/v1/rpc/jg_admin_list_employees';
    if(req.headers.authorization!==bearer||route.search||(!realAuth&&!realAdmin&&!simulatedList)){res.writeHead(403);res.end();return;}
    if(simulatedList){
      if(authCalls<1||adminCalls<1){res.writeHead(403);res.end();return;}
      listCalls++;req.resume();res.writeHead(200,{'content-type':'application/json'});res.end('[]');return;
    }
    const dest=http.request(new URL(route.pathname,upstream),{method:req.method,headers:{...req.headers,host:upstream.host}},reply=>{
      if(reply.statusCode===200){if(realAuth)authCalls++;if(realAdmin)adminCalls++;}
      res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
    });
    dest.on('error',()=>{res.writeHead(502);res.end();});req.pipe(dest);
  });
  await new Promise((resolve,reject)=>{proxy.once('error',reject);proxy.listen(0,'127.0.0.1',resolve);});
  process.env.SUPABASE_URL='http://127.0.0.1:'+proxy.address().port;
  app=await NestFactory.create(AppModule,{logger:false,abortOnError:false});
  await app.listen(0,'127.0.0.1');
  const response=await fetch('http://127.0.0.1:'+app.getHttpServer().address().port+'/admin/employees',{headers:{Authorization:bearer},signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  const noStore=response.headers.get('cache-control')==='no-store';
  const exactEmpty=data&&Object.keys(data).join(',')==='items'&&Array.isArray(data.items)&&data.items.length===0;
  process.stdout.write(JSON.stringify({status:response.status,passed:response.status===200&&noStore&&exactEmpty&&authCalls>=1&&adminCalls>=1&&listCalls===1,real_auth:authCalls>=1,real_admin_check:adminCalls>=1,simulated_list_rpc:listCalls===1,empty_items:!!exactEmpty,no_store:noStore}));
}
main().catch(()=>{process.exitCode=1;}).finally(async()=>{if(app)await app.close();if(proxy)await new Promise(r=>proxy.close(r));});
`;
  const proc=spawnSync('docker',['exec','-i','jg-api-qa','node','-'],{input:script,encoding:'utf8',timeout:45000,maxBuffer:65536});
  if(proc.status!==0)throw Error('controlled HTTP test failed');
  const result=JSON.parse(proc.stdout);
  return {status:result.status,passed:result.passed===true&&result.real_auth===true&&result.real_admin_check===true&&result.simulated_list_rpc===true&&result.empty_items===true&&result.no_store===true,observations:{real_auth:result.real_auth===true,real_admin_check:result.real_admin_check===true,simulated_list_rpc:result.simulated_list_rpc===true,empty_items:result.empty_items===true,no_store:result.no_store===true}};
}

async function runCase(t){
  let observed=null,passed=false,reason=null,observations=null;
  try{
    if(t.stage==='controlled-empty'){
      const result=controlledEmpty(tokens.admin);observed=result.status;observations=result.observations;passed=t.statuses.includes(observed)&&result.passed;
    }else{
      if(t.stage==='empty-db'){
        const count=localQuery("BEGIN READ ONLY; SELECT to_json(count(*)) FROM public.employees; ROLLBACK;");
        if(count!==0)throw Error('expected empty fixture');
        observations={employee_count:0,real_authorization:true};
      }
      const r=await request(t.target==='api'?api:supabase,t.path,{method:t.method,body:t.body,token:tokens[t.profile],key:t.target==='rpc'?anon:undefined});
      observed=r.status;passed=t.statuses.includes(r.status);
      if(t.noStore)passed=passed&&r.noStore;
      if(t.assert==='employee-list')passed=passed&&r.data&&Object.keys(r.data).join(',')==='items'&&employeeArray(r.data.items);
      if(t.assert==='employee-array')passed=passed&&employeeArray(r.data);
      if(t.assert==='json-equals')passed=passed&&r.parsed===true&&isDeepStrictEqual(r.data,t.expected);
      observations={...(observations||{}),no_store:t.noStore?r.noStore:null,assertion:t.assert||null,assertion_passed:t.assert?!!passed:null};
    }
    if(!passed)reason='status_or_contract_mismatch';
  }catch{reason='request_failed';}
  checks.push({id:t.id,profile:t.profile,target:t.target,stage:t.stage||'live',expected_statuses:t.statuses,observed_status:observed,passed:!!passed,observations,reason});
  console.log(t.id+': '+(passed?'PASS':'FAIL')+' ('+(observed??'no response')+')');
}
try{
  tokens.admin=await createProfile('admin-qa@example.test');
  tokens.nonadmin=await createProfile('nonadmin-qa@example.test');
  const anonSession=await request(supabase,'/auth/v1/signup',{method:'POST',key:anon,body:{data:{}}});
  if(![200,201].includes(anonSession.status)||typeof anonSession.data?.access_token!=='string')throw Error('synthetic anonymous login failed');
  tokens.anonymous=anonSession.data.access_token;
  for(const t of suite.tests.filter(t=>t.stage==='empty-db'))await runCase(t);
  psql("SELECT jg_private.bootstrap_first_admin('admin-qa@example.test','QA administrator');");
  if(suite.fixture==='employee-list'){
    psql("INSERT INTO public.employees(id,display_name,active) VALUES ('"+fixtureId+"','QA multi-role',true),('"+inactiveId+"','QA inactive',false); INSERT INTO public.employee_roles(employee_id,role) VALUES ('"+fixtureId+"','operator'),('"+fixtureId+"','stock_manager'); INSERT INTO jg_private.employee_credentials(employee_id,encoded_hash,algorithm,parameters,pepper_version,credential_version) VALUES ('"+fixtureId+"','QA-NOT-A-REAL-CREDENTIAL-NONUSABLE','pbkdf2-sha256','{}',1,1);");
  }
  for(const t of suite.tests.filter(t=>t.stage!=='empty-db'))await runCase(t);
}catch{checks.push({id:'prepare-fixtures',passed:false,reason:'synthetic auth or fixture preparation failed'});}
const report=writeReport();
if(!report.passed)process.exitCode=1;
