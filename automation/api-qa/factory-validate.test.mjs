import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const validator=fileURLToPath(new URL('./factory-validate.mjs',import.meta.url));
const registry=JSON.parse(readFileSync(new URL('./suites.json',import.meta.url),'utf8'));
const task='API-EMP-DETAIL';
const suite=registry.suites[task];
const old=structuredClone(registry);delete old.suites[task];
function fixture(proposal, prior=old, changed=[{filename:'backend/sql/admin-get-employee.sql',status:'added'}]){
  const dir=mkdtempSync(join(tmpdir(),'jg-factory-'));
  try{
    const git=(...args)=>{const r=spawnSync('git',args,{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,r.stderr);};
    git('init','-q');git('config','user.name','QA');git('config','user.email','qa@example.test');
    mkdirSync(join(dir,'backend/sql'),{recursive:true});
    for(const name of ['admin-list-employees.sql','admin-get-employee.sql','outside.sql'])writeFileSync(join(dir,'backend/sql',name),'-- inert fixture\n');
    git('add','.');git('commit','-qm','fixture');
    for(const [name,data] of Object.entries({proposal,registry:prior,changed}))writeFileSync(join(dir,name+'.json'),JSON.stringify(data));
    const r=spawnSync(process.execPath,[validator,join(dir,'proposal.json'),join(dir,'registry.json'),dir,join(dir,'changed.json'),join(dir,'out.json')],{encoding:'utf8',env:{...process.env,QA_TASK:task+'-v0-15-0'}});
    return {status:r.status,error:r.stderr,output:r.status===0?JSON.parse(readFileSync(join(dir,'out.json'),'utf8')):null};
  }finally{rmSync(dir,{recursive:true,force:true});}
}
function modify(fn){const s=structuredClone(suite);fn(s);return s;}
test('accepts complete real auth matrix and preserves existing suites',()=>{const r=fixture(suite);assert.equal(r.status,0,r.error);assert.deepEqual(r.output.suites[task],suite);delete r.output.suites[task];assert.deepEqual(r.output,old);});
test('rejects replacing existing suite',()=>assert.notEqual(fixture(suite,registry).status,0));
test('rejects unsupported fixture',()=>assert.notEqual(fixture(modify(s=>s.fixture='custom')).status,0));
test('rejects unregistered SQL migration',()=>assert.notEqual(fixture(modify(s=>s.migrations.push('backend/sql/outside.sql'))).status,0));
test('rejects omitted changed migration',()=>assert.notEqual(fixture(modify(s=>s.migrations=['backend/sql/admin-list-employees.sql'])).status,0));
test('rejects path traversal and external URL',()=>assert.notEqual(fixture(modify(s=>s.tests[0].path='https://example.com')).status,0));
test('rejects duplicate case IDs',()=>assert.notEqual(fixture(modify(s=>s.tests[1].id=s.tests[0].id)).status,0));
test('rejects exposed PIN in expected payload',()=>assert.notEqual(fixture(modify(s=>s.tests.find(t=>t.assert==='json-equals'&&t.expected)?.expected&&(s.tests.find(t=>t.assert==='json-equals'&&t.expected).expected.pin='test'))).status,0));
test('rejects missing exact positive JSON',()=>assert.notEqual(fixture(modify(s=>{const t=s.tests.find(t=>t.statuses.includes(200));delete t.assert;delete t.expected;})).status,0));
test('rejects missing no-store',()=>assert.notEqual(fixture(modify(s=>delete s.tests.find(t=>t.target==='api'&&t.statuses.includes(200)).noStore)).status,0));
test('rejects missing auth matrix',()=>assert.notEqual(fixture(modify(s=>s.tests=s.tests.filter(t=>t.profile!=='nonadmin'))).status,0));
test('rejects anonymous success',()=>assert.notEqual(fixture(modify(s=>s.tests.find(t=>t.profile==='none').statuses=[200])).status,0));
test('rejects generated executable assertion',()=>assert.notEqual(fixture(modify(s=>s.tests[0].assert='eval')).status,0));
test('rejects write-oriented API for this factory version',()=>assert.notEqual(fixture(modify(s=>s.tests[0].method='PATCH')).status,0));
test('rejects arbitrary SQL property',()=>assert.notEqual(fixture(modify(s=>s.sql='select 1')).status,0));
