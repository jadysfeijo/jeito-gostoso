import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
import pg from 'pg';
const e=process.env;
assert.equal(process.getuid(),65534);
assert(!e.GITHUB_TOKEN&&!e.OPENAI_API_KEY&&!fs.existsSync('/var/run/docker.sock'));
assert.throws(()=>fs.writeFileSync('/qa/smoke.mjs','tamper'));
async function ready(url){let reason='unknown';for(let i=0;i<40;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(2000)});if(r.ok){console.log('READY '+url);return;}reason='HTTP '+r.status;}catch(e){reason=e.cause?.code||e.name;}await new Promise(r=>setTimeout(r,1000));}throw Error('local fixture unavailable: '+url+' ('+reason+')');}
await ready(e.QA_API_URL+'/health');
await ready(e.QA_SUPABASE_URL+'/auth/v1/health');
const db=new pg.Client({connectionString:e.QA_DB_URL});await db.connect();try{assert.equal((await db.query('select 1 as n')).rows[0].n,1);}finally{await db.end();}
async function login(email){const r=await fetch(e.QA_SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:e.QA_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password:e.QA_PASSWORD})});assert.equal(r.status,200);return (await r.json()).access_token;}
for(const [email,status] of [[e.QA_ADMIN_EMAIL,200],[e.QA_NONADMIN_EMAIL,403]]){const token=await login(email);assert(token);const r=await fetch(e.QA_API_URL+'/admin/me',{headers:{Authorization:'Bearer '+token}});assert.equal(r.status,status);}
if(e.QA_TASK.startsWith('ANG-')){
 await ready(e.QA_FRONTEND_URL+'/login');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{const page=await browser.newPage();await page.goto(e.QA_FRONTEND_URL+'/login');await page.getByTestId('auth.email').fill(e.QA_ADMIN_EMAIL);await page.getByTestId('auth.password').fill(e.QA_PASSWORD);await page.getByTestId('auth.submit').click();await page.waitForURL('**/admin',{timeout:30000});}finally{await browser.close();}
}
console.log('REAL_LOCAL_AUTH_AND_SERVICE_SMOKE_PASSED');
