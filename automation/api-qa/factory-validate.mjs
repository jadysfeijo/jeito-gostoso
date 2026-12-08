// Validate model-proposed declarative suites. Never evaluate model code or SQL.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const fail = message => { throw Error(message); };
const readJSON = file => JSON.parse(fs.readFileSync(file,'utf8'));
const task = process.env.QA_TASK || '';
const base = task.replace(/-v\d+-\d+-\d+$/, '');
if (!/^[A-Z][A-Z0-9-]{1,60}-v\d+-\d+-\d+$/.test(task)) fail('invalid task');
const [proposalFile,registryFile,targetPath,changedFilesFile,outputFile] = process.argv.slice(2);
const reg = readJSON(registryFile), proposal = readJSON(proposalFile), changed = readJSON(changedFilesFile);
if(reg.version!==1||!reg.suites||Object.hasOwn(reg.suites,base)) fail('suite already registered or registry invalid');
if(!proposal||Object.keys(proposal).sort().join(',')!=='fixture,limitations,migrations,tests')fail('invalid suite fields');
if(!['base','employee-list'].includes(proposal.fixture))fail('unsupported fixture; reviewed infrastructure extension required');
const approvedMigrations=new Set(Object.values(reg.suites).flatMap(s=>s.migrations));
const changedMigrations=new Set(changed.filter(x=>x.status==='added'||x.status==='modified').map(x=>x.filename).filter(x=>/^backend\/sql\/[a-zA-Z0-9_-]+\.sql$/.test(x)));
if(!Array.isArray(proposal.migrations)||proposal.migrations.length>40||new Set(proposal.migrations).size!==proposal.migrations.length||proposal.migrations.some(m=>typeof m!=='string'||!/^backend\/sql\/[a-zA-Z0-9_-]+\.sql$/.test(m)||!approvedMigrations.has(m)&&!changedMigrations.has(m)))fail('migration not within reviewed dependency or target diff');
if([...changedMigrations].some(m=>!proposal.migrations.includes(m)))fail('changed migration omitted');
for(const m of proposal.migrations){const r=spawnSync('git',['-C',targetPath,'ls-tree','HEAD','--',m],{encoding:'utf8'});if(r.status!==0||!/^100644 blob [0-9a-f]{40}\t/.test(r.stdout))fail('migration not a regular target Git blob');}
if(!Array.isArray(proposal.tests)||proposal.tests.length<4||proposal.tests.length>60)fail('invalid test count');
const ids=new Set(), allowedProfiles=['none','anon','nonadmin','anonymous','admin'], targets=new Map();
const sensitive=/^(?:password|pin|pin_hash|hash|encoded_hash|encodedHash|credential_version|credentialVersion|token|access_token|refresh_token|secret|pepper|service_role_key)$/i;
function safeJSON(value,depth=0){
  if(depth>6)fail('JSON nesting exceeded');
  if(value===null||typeof value==='boolean'||typeof value==='number')return;
  if(typeof value==='string'){if(value.length>500)fail('value too long');return;}
  if(Array.isArray(value)){if(value.length>100)fail('array too long');for(const v of value)safeJSON(v,depth+1);return;}
  if(!value||typeof value!=='object'||Object.keys(value).length>30)fail('invalid JSON');
  for(const [k,v] of Object.entries(value)){if(sensitive.test(k)||['__proto__','constructor','prototype'].includes(k))fail('sensitive/unsafe JSON key');safeJSON(v,depth+1);}
}
for(const t of proposal.tests){
  if(!t||typeof t!=='object'||Object.keys(t).some(k=>!['id','target','profile','method','path','statuses','body','assert','expected','noStore'].includes(k)))fail('unsupported test fields');
  if(typeof t.id!=='string'||! /^[a-z0-9-]{1,100}$/.test(t.id)||ids.has(t.id)||!allowedProfiles.includes(t.profile)||!['api','rpc'].includes(t.target)||!Array.isArray(t.statuses)||!t.statuses.length||t.statuses.length>3||t.statuses.some(s=>!Number.isInteger(s)||s<200||s>499))fail('invalid test');
  ids.add(t.id);
  // First factory version supports read-oriented admin APIs and RPC calls only.
  if(t.target==='api'&&(t.method!=='GET'||!/^\/admin\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(t.path)||t.body!==undefined||t.profile==='anon'))fail('unsupported API case');
  if(t.target==='rpc'&&(t.method!=='POST'||!/^\/rest\/v1\/rpc\/jg_admin_[a-z0-9_]+$/.test(t.path)||t.profile==='none'))fail('unsupported RPC case');
  if(t.path.length>240||t.noStore!==undefined&&typeof t.noStore!=='boolean')fail('invalid request settings');
  if(t.body!==undefined){safeJSON(t.body);if(JSON.stringify(t.body).length>8192)fail('body exceeds bound');}
  if(t.assert!==undefined&&t.assert!=='json-equals')fail('unsupported assertion');
  if(t.assert==='json-equals'){if(!Object.hasOwn(t,'expected'))fail('missing exact expectation');safeJSON(t.expected);if(JSON.stringify(t.expected).length>8192)fail('expectation exceeds bound');}
  if(t.statuses.some(s=>s>=200&&s<300)&&(t.profile!=='admin'||t.assert!=='json-equals'||t.statuses.length!==1||t.target==='api'&&t.noStore!==true))fail('success requires exact authenticated contract and no-store for HTTP');
  if(t.profile!=='admin'&&t.statuses.some(s=>s!==401&&s!==403))fail('unauthorized must deny');
  // At least one success and one denied request must match the same method and route.
  const key=t.target+' '+t.method+' '+t.path;
  const bucket=targets.get(key)||[];bucket.push(t);targets.set(key,bucket);
}
if(![...targets.values()].some(ts=>ts.some(t=>t.target==='api'&&t.profile==='admin'&&t.statuses[0]===200)&&['none','nonadmin','anonymous'].every(p=>ts.some(t=>t.profile===p&&t.statuses.every(s=>s===401||s===403)))))fail('missing matching real HTTP auth matrix');
if(proposal.tests.some(t=>t.target==='rpc')&&![...targets.values()].some(ts=>ts.some(t=>t.target==='rpc'&&t.profile==='admin'&&t.statuses[0]===200)&&['anon','nonadmin','anonymous'].every(p=>ts.some(t=>t.profile===p&&t.statuses.every(s=>s===401||s===403)))))fail('missing matching RPC auth matrix');
if(!Array.isArray(proposal.limitations)||proposal.limitations.length>8||proposal.limitations.some(s=>typeof s!=='string'||s.length>500))fail('invalid limitations');
reg.suites[base]=proposal;
fs.writeFileSync(outputFile,JSON.stringify(reg,null,2)+'\n');
console.log('Validated one new declarative suite: '+base+' ('+proposal.tests.length+' tests)');
