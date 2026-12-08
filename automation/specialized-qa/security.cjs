/* Trusted initial security suite; disposable local Supabase only. */
const { randomUUID, randomBytes, pbkdf2Sync } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const fs=require('node:fs');const checks=[];
const assert = require('node:assert/strict');
const base = process.env.SUPABASE_URL;
const ref = process.env.SUPABASE_PROJECT_REF;
const serviceKey = process.env.JG_SUPABASE_SERVICE_KEY;
const anonKey = process.env.SUPABASE_ANON_KEY;
const db = new URL(process.env.DB_URL);
const pepper = process.env.PIN_PEPPER_V1;
const attemptKey = process.env.ATTEMPT_HMAC_KEY;
if(base!=='http://127.0.0.1:54321'||!['127.0.0.1','localhost'].includes(db.hostname)||db.port!=='54322'||!['postgresql:','postgres:'].includes(db.protocol))throw Error('Refusing non-local environment');
for (const [name, value] of Object.entries({ serviceKey, anonKey, pepper, attemptKey })) if (!value) throw Error('Missing ' + name);
const ids = { employee: randomUUID(), terminal: randomUUID(), operation: randomUUID(), user: null, session: null };
const pin = '0429', wrong = '0000';
let server;
const sqlString = x => "'" + String(x).replaceAll("'", "''") + "'";
async function query(sql) {
 const read=/^\s*select\b/i.test(sql);
 const input=read?'SELECT coalesce(json_agg(q),\'[]\'::json) FROM ('+sql.trim().replace(/;$/,'')+') q;':sql;
 const r=spawnSync('psql',['--no-psqlrc','-qAt','-v','ON_ERROR_STOP=1',db.toString()],{input,encoding:'utf8',timeout:30000});
 if(r.status!==0)throw Error('Local SQL failed');
 return read?JSON.parse(r.stdout.trim()):[];
}
async function request(path, method, key, body, bearer) {
  const headers = { apikey: key, 'content-type': 'application/json' };
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
async function confirm(jwt, operationId, value) {
  const res = await fetch('http://127.0.0.1:3000/terminal/operations/confirm', {
    method: 'POST', headers: { authorization: 'Bearer ' + jwt, 'content-type': 'application/json' },
    body: JSON.stringify({ operationId, employeeId: ids.employee, pin: value }), signal: AbortSignal.timeout(30000)
  });
  assert.equal(res.status, 201);
  return res.json();
}
async function makeOperation() {
  ids.operation = randomUUID();
  await query(`insert into public.operation_requests(id,terminal_id,session_id,operation_type,idempotency_key,version,command,command_hash,state)
    values (${sqlString(ids.operation)},${sqlString(ids.terminal)},${sqlString(ids.session)},'jg_reference_check',${sqlString(randomUUID())},1,
    '{"kind":"reference_check","v":1}'::jsonb,jg_private.command_hash('jg_reference_check','{"kind":"reference_check","v":1}'::jsonb),'prepared')`);
  return ids.operation;
}
async function checkRateLimitPreflight() {
  // The backend intentionally uses a shared origin:unverified scope. Do not reset it.
  // This suite needs 8 real attempts; a prior run may consume the 10-attempt window.
  const rows = await query(`select attempt_count,blocked_until,window_started_at
    from jg_private.pin_attempts where scope='origin'
    and subject_hash=encode(hmac('origin:origin:unverified',${sqlString(attemptKey)},'sha256'),'hex')
    and (blocked_until>now() or window_started_at>now()-interval '15 minutes')`);
  const item = rows[0];
  if (item && (new Date(item.blocked_until || 0)>new Date() || Number(item.attempt_count)>2)) {
    const until = new Date(item.blocked_until || 0)>new Date()
      ? item.blocked_until
      : new Date(new Date(item.window_started_at).getTime()+15*60*1000).toISOString();
    throw Error('Homologation origin rate limit already consumed: wait until '+until+' before rerunning; no security counters were reset');
  }
}
async function main() {
  await checkRateLimitPreflight();
  // Real anonymous sign-in: access token and session_id are minted by Supabase Auth.
  const login = await request('/auth/v1/signup', 'POST', anonKey, {});
  assert.equal(login.status, 200, 'Anonymous sign-in requires Allow anonymous sign-ins in homologation');
  const jwt = login.body?.access_token;
  ids.user = login.body?.user?.id;
  assert.ok(jwt && ids.user, 'Anonymous auth session missing');
  const claims = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
  ids.session = claims.session_id;
  assert.ok(ids.session && claims.is_anonymous === true, 'Expected anonymous JWT with session_id');
  const salt = randomBytes(16);
  const encoded = 'pbkdf2-sha256$600000$' + salt.toString('base64') + '$' +
    pbkdf2Sync(pin + pepper, salt, 600000, 32, 'sha256').toString('base64');
  await query(`insert into public.employees(id,display_name,active,credential_version)
    values (${sqlString(ids.employee)},'QA HTTP E2E disposable',true,1);
    insert into public.employee_roles(employee_id,role) values (${sqlString(ids.employee)},'operator');
    insert into jg_private.employee_credentials(employee_id,encoded_hash,algorithm,parameters,pepper_version,credential_version)
    values (${sqlString(ids.employee)},${sqlString(encoded)},'pbkdf2-sha256','{"iterations":600000,"keylen":32,"digest":"sha256"}'::jsonb,1,1);
    insert into public.terminals(id,name,auth_user_id,active,created_by,activated_at)
    values (${sqlString(ids.terminal)},'QA HTTP E2E disposable',${sqlString(ids.user)},true,${sqlString(ids.user)},now());
    insert into jg_private.terminal_sessions(session_id,terminal_id,auth_user_id)
    values (${sqlString(ids.session)},${sqlString(ids.terminal)},${sqlString(ids.user)});`);
  server = spawn('node', ['dist/main.js'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: '3000' } });
  server.stdout.resume();
  server.stderr.resume();
  for (let i=0;i<40;i++) {
    if (server.exitCode !== null) throw Error('NestJS exited before becoming ready');
    try { await fetch('http://127.0.0.1:3000/', { signal: AbortSignal.timeout(1000) }); break; }
    catch { await new Promise(r=>setTimeout(r,500)); }
    if (i===39) throw Error('NestJS did not start');
  }
  let op = await makeOperation();
  assert.deepEqual(await confirm(jwt, op, wrong), { ok: false, reason: 'denied' });
  checks.push({id:"incorrect-PIN-denied",passed:true});
  assert.deepEqual(await confirm('not-a-valid-jwt', op, pin), { ok: false, reason: 'unavailable' }); // authentication exception caught by service
  checks.push({id:"invalid-JWT-not-accepted",passed:true});
  assert.deepEqual(await confirm(jwt, op, pin), { ok: true, operationId: op });
  checks.push({id:"correct-PIN-confirmed",passed:true});
  assert.notEqual((await confirm(jwt, op, pin)).ok, true);
  checks.push({id:"replay-rejected",passed:true});
  op = await makeOperation();
  for (let i=0;i<4;i++) assert.equal((await confirm(jwt, op, wrong)).ok, false);
  assert.equal((await confirm(jwt, op, pin)).ok, false, 'Correct PIN must be denied after five failures');
  checks.push({id:"five-failures-block-subsequent-correct-PIN",passed:true});
  const check = await query(`select
    (select count(*) from public.operation_requests where id=${sqlString(ids.operation)} and state='prepared') as blocked_operation_prepared,
    (select count(*) from jg_private.pin_attempts where blocked_until>now()) as blocked_scopes,
    (select count(*) from public.audit_events where terminal_id=${sqlString(ids.terminal)} and event_type='reference_command_executed') as executed_audits`);
  assert.equal(Number(check[0].blocked_operation_prepared), 1);
  assert.ok(Number(check[0].blocked_scopes)>=1);
  assert.equal(Number(check[0].executed_audits), 1);
  checks.push({id:"operation-state-and-successful-execution-audit",passed:true});
}
async function cleanup() {
  if (server) { server.kill('SIGTERM'); await new Promise(r=>setTimeout(r,500)); }
  // Audit events are immutable and FK-linked. Preserve the minimal audit trail and
  // referenced synthetic entities; revoke credentials and deactivate the fixtures.
  // Never disable audit triggers or delete shared origin rate-limit counters.
  if (ids.user) {
    await query(`update public.terminals set active=false, revoked_at=now()
      where id=${sqlString(ids.terminal)} and name='QA HTTP E2E disposable';
      update jg_private.terminal_sessions set revoked_at=now()
      where terminal_id=${sqlString(ids.terminal)};
      update public.employees set active=false
      where id=${sqlString(ids.employee)} and display_name='QA HTTP E2E disposable';
      delete from jg_private.employee_credentials where employee_id=${sqlString(ids.employee)};
      delete from public.employee_roles where employee_id=${sqlString(ids.employee)};
      delete from jg_private.pin_attempts where subject_hash in (
        encode(hmac('employee:'||${sqlString(ids.employee)},${sqlString(attemptKey)},'sha256'),'hex'),
        encode(hmac('terminal:'||${sqlString(ids.terminal)},${sqlString(attemptKey)},'sha256'),'hex')
      );`);
    console.log('QA fixtures deactivated, credentials removed; immutable audit trail preserved');
  }
}
(async()=>{let passed=false;try{await main();passed=true;}catch{checks.push({id:'suite-execution',passed:false});}finally{try{await cleanup();}catch{passed=false;checks.push({id:'fixture-cleanup',passed:false});}fs.writeFileSync(process.env.QA_REPORT,JSON.stringify({contract_version:1,executor:'security_qa',environment:'isolated_homologacao',task_id:process.env.QA_TASK,pr_number:Number(process.env.QA_PR),head_sha:process.env.QA_SHA,request_hash:process.env.QA_REQUEST_HASH,checks,passed,limitations:['Initial SEC-PIN integration coverage only; concurrency, escalating duration, version revocation, legacy migration and atomic ticket tests still required.']},null,2));if(!passed)process.exitCode=1;}})();
