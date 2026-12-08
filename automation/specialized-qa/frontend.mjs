import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base='http://127.0.0.1:4200';
const checks=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function eventually(label,fn){for(let i=0;i<60;i++){try{if(await fn())return;}catch{}await sleep(100);}throw Error(label);}
const browser=await chromium.launch({headless:true});
async function test(id,fn){let context;try{context=await browser.newContext();await context.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===base?route.continue():route.abort();});const page=await context.newPage();await fn(page);checks.push({id,passed:true});console.log(id+': PASS');}catch(error){const reason=String(error?.message||'assertion failed').split('\n')[0].slice(0,220);checks.push({id,passed:false,reason});console.log(id+': FAIL — '+reason);}finally{await context?.close();}}
const field=(p,id)=>p.getByTestId(id);
await test('A01-AC01',async p=>{await p.goto(base+'/login');await field(p,'auth.submit').click();await p.getByText('Informe seu e-mail.',{exact:true}).waitFor();await p.getByText('Informe sua senha.',{exact:true}).waitFor();assert.equal(await field(p,'auth.email').getAttribute('aria-invalid'),'true');assert.equal(await field(p,'auth.password').getAttribute('aria-invalid'),'true');});
await test('A01-AC03',async p=>{await p.goto(base+'/login');await field(p,'auth.password-toggle').click();await eventually('password should become visible',async()=>await field(p,'auth.password').getAttribute('type')==='text'&&await field(p,'auth.password-toggle').getAttribute('aria-pressed')==='true');await field(p,'auth.password-toggle').click();await eventually('password should become hidden',async()=>await field(p,'auth.password').getAttribute('type')==='password');});
await test('A01-AC13-invalid-link',async p=>{await p.goto(base+'/login/nova-senha?error=expired');await field(p,'auth.reset-invalid').waitFor();await field(p,'auth.request-new-link').click();await field(p,'auth.forgot-email').waitFor();});
await test('A01-AC15',async p=>{await p.setViewportSize({width:390,height:844});await p.goto(base+'/login');await field(p,'auth.screen').waitFor();await eventually('brand hidden on mobile',async()=>!(await p.locator('.auth-brand').isVisible()));await p.setViewportSize({width:1440,height:900});await eventually('brand visible on desktop',async()=>await p.locator('.auth-brand').isVisible());});
await browser.close();
fs.writeFileSync(process.env.QA_REPORT,JSON.stringify({contract_version:1,executor:'frontend_qa',environment:'isolated_browser',task_id:process.env.QA_TASK,head_sha:process.env.QA_SHA,pr_number:Number(process.env.QA_PR),request_hash:process.env.QA_REQUEST_HASH,checks,passed:checks.length===4&&checks.every(x=>x.passed),limitations:['Browser-only initial coverage: no live authentication, recovery success, backend authorization or session expiry evidence. Partial AC13 only.']},null,2));
if(checks.some(x=>!x.passed))process.exitCode=1;
