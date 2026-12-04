/* Manual-only homologation. Requires short-lived admin access JWT in environment secret.
   Audit rows and linked QA entities are intentionally retained, inactive. */
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const base = process.env.SUPABASE_URL;
const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
let jwt;
if (ref !== 'uxdlobvqebropitefkdm' || base !== 'https://uxdlobvqebropitefkdm.supabase.co') throw Error('Homologation only');
if (!token || !process.env.SUPABASE_ANON_KEY || !process.env.JG_HML_ADMIN_PASSWORD) throw Error('Missing required secret');
const ids = { employee: null, terminal: null };
const tag = 'QA ADMIN HTTP ' + randomUUID();
const sql = v => "'" + String(v).replaceAll("'", "''") + "'";
async function query(q) {
 const r=await fetch('https://api.supabase.com/v1/projects/'+ref+'/database/query',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query:q}),signal:AbortSignal.timeout(30000)});
 const body=await r.text();if(!r.ok)throw Error('DB verification failed HTTP '+r.status+': '+body.slice(0,200));return JSON.parse(body);
}
async function call(method,path,auth,body) {
 const r=await fetch('http://127.0.0.1:3000'+path,{method,headers:{authorization:auth||'', 'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 return {status:r.status,body:await r.json().catch(()=>null)};
}
async function main() {
 let server;
 try {
  server=spawn('node',['dist/main.js'],{env:{...process.env,PORT:'3000'},stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',x=>process.stdout.write(x));server.stderr.on('data',x=>process.stderr.write(x));
  let ready=false;
  for(let i=0;i<40;i++){if(server.exitCode!==null)throw Error('Backend stopped');try{const r=await fetch('http://127.0.0.1:3000/health');if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}
  if(!ready)throw Error('Backend not ready');
  const login=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:process.env.SUPABASE_ANON_KEY,'content-type':'application/json'},body:JSON.stringify({email:'jadyfeijo@hotmail.com',password:process.env.JG_HML_ADMIN_PASSWORD}),signal:AbortSignal.timeout(30000)});
  if(!login.ok)throw Error('Admin sign-in failed HTTP '+login.status);
  const session=await login.json();jwt=session.access_token;
  if(!jwt)throw Error('Admin sign-in did not return an access token');
  const me=await call('GET','/admin/me','Bearer '+jwt);
  assert.equal(me.status,200,'Admin JWT expired or user not authorized: '+JSON.stringify(me.body).slice(0,160));
  console.log('PASS admin authentication');
  const denied=await call('POST','/admin/employees','Bearer invalid-jwt',{name:tag});
  assert.ok(denied.status===401||denied.status===403,'Invalid JWT must not create employee');
  console.log('PASS invalid JWT rejected');
  const bad=await call('POST','/admin/employees','Bearer '+jwt,{name:''});
  assert.equal(bad.status,400);console.log('PASS invalid input rejected');
  const created=await call('POST','/admin/employees','Bearer '+jwt,{name:tag});
  assert.equal(created.status,201,'Create employee failed: '+JSON.stringify(created.body).slice(0,200));
  ids.employee=created.body?.employeeId;assert.match(ids.employee,/^[0-9a-f-]{36}$/i);
  console.log('PASS employee created');
  const role=await call('PATCH','/admin/employees/'+ids.employee+'/role','Bearer '+jwt,{role:'operator',granted:true});
  assert.equal(role.status,200);assert.deepEqual(role.body,{ok:true});console.log('PASS role granted');
  const inactive=await call('PATCH','/admin/employees/'+ids.employee+'/active','Bearer '+jwt,{active:false});
  assert.equal(inactive.status,200);console.log('PASS employee deactivated');
  const active=await call('PATCH','/admin/employees/'+ids.employee+'/active','Bearer '+jwt,{active:true});
  assert.equal(active.status,200);console.log('PASS employee reactivated');
  const terminal=await call('POST','/admin/terminals','Bearer '+jwt,{name:tag});
  assert.equal(terminal.status,201,'Create terminal failed: '+JSON.stringify(terminal.body).slice(0,200));
  ids.terminal=terminal.body?.terminalId;assert.match(ids.terminal,/^[0-9a-f-]{36}$/i);
  console.log('PASS terminal created');
  const revoke=await call('DELETE','/admin/terminals/'+ids.terminal,'Bearer '+jwt);
  assert.equal(revoke.status,200);console.log('PASS terminal revoked');
  const check=await query(`select
    (select count(*) from public.employees where id=${sql(ids.employee)} and active) as active_employee,
    (select count(*) from public.employee_roles where employee_id=${sql(ids.employee)} and role='operator') as operator_roles,
    (select count(*) from public.terminals where id=${sql(ids.terminal)} and active) as active_terminal`);
  assert.equal(Number(check[0].active_employee),1);
  assert.equal(Number(check[0].operator_roles),1);
  assert.equal(Number(check[0].active_terminal),0);
  console.log('PASS database state verified');
 } finally {
  if(jwt){try{await fetch(base+'/auth/v1/logout',{method:'POST',headers:{apikey:process.env.SUPABASE_ANON_KEY,authorization:'Bearer '+jwt},signal:AbortSignal.timeout(10000)})}catch{console.warn('Session logout unavailable; access token expires normally')}}
  if(server){server.kill('SIGTERM');await new Promise(r=>setTimeout(r,500))}
  if(ids.employee){await query(`update public.employees set active=false where id=${sql(ids.employee)} and display_name=${sql(tag)};delete from public.employee_roles where employee_id=${sql(ids.employee)};`);console.log('QA employee deactivated; immutable audit retained')}
  if(ids.terminal){await query(`update public.terminals set active=false,revoked_at=coalesce(revoked_at,now()) where id=${sql(ids.terminal)} and name=${sql(tag)};`)}
 }
}
main().catch(e=>{console.error('ADMIN E2E FAIL:',e.message);process.exitCode=1});
