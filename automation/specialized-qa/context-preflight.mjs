import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import {selectSql} from './sql-context.mjs';
const fixture=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const out=process.argv[3];
const git=(repo,args)=>execFileSync('git',['-C',repo,...args],{maxBuffer:8*1024*1024});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const control=git('control',['rev-parse','HEAD']).toString().trim();
assert.equal(git('target',['rev-parse','HEAD']).toString().trim(),fixture.sha);
execFileSync('node',['control/automation/specialized-qa/context.mjs','collect',out],{env:{...process.env,QA_TASK:fixture.task,QA_SHA:fixture.sha,GITHUB_SHA:control,REQUESTS:JSON.stringify(fixture.requests)},stdio:'inherit'});
const manifest=JSON.parse(fs.readFileSync(out+'.manifest.json','utf8'));const compact=fs.readFileSync(out,'utf8');
const key=f=>f.repo+':'+f.path+':'+(f.offset??'whole');
assert.equal(new Set(manifest.files.map(key)).size,manifest.files.length);
for(const f of manifest.files){const original=git(f.repo,['show','HEAD:'+f.path]).toString('utf8');const exact=f.offset===undefined?original:original.slice(f.offset,f.offset+f.content.length);assert.equal(exact,f.content,'source mismatch '+key(f));assert.equal(hash(Buffer.from(exact)),f.sha256);assert(compact.includes('\n--- '+f.repo+'/'+f.path+(f.offset===undefined?'':' offset='+f.offset)+' ---\n'+f.content+'\n'),'missing block '+key(f));}
const migrations=manifest.baseline.map(m=>{const b=git('control',['show','HEAD:'+m.path]);assert.equal(hash(b),m.sha256);assert.equal(b.length,m.bytes);return {path:m.path,content:b.toString('utf8')}});
let scenarios=0;const sqlKeys=new Set();for(const r of fixture.requests)for(const check of r.required_checks){scenarios++;const s=selectSql(migrations,{...r,required_checks:[check]},fixture.task.startsWith('SEC-'));for(const x of s.entries){sqlKeys.add('control:'+x.path+':'+x.offset);assert(manifest.files.some(f=>f.repo==='control'&&f.path===x.path&&f.offset===x.offset&&f.content===x.text),'missing scenario SQL');}}
const available=new Set(git('target',['ls-tree','-r','--name-only','-z','HEAD']).toString().split('\0'));const targetFiles=new Set(manifest.files.filter(f=>f.repo==='target').map(f=>f.path));for(const f of manifest.files.filter(f=>f.repo==='target')){for(const m of f.content.matchAll(/(?:from\s+|import\s*\(\s*|import\s+|templateUrl\s*:\s*|styleUrls?\s*:\s*(?:\[\s*)?)['"](\.[^'"]+)['"]/g)){const parts=f.path.split('/').slice(0,-1);for(const seg of m[1].split('/')){if(seg==='..')parts.pop();else if(seg!=='.')parts.push(seg);}const stem=parts.join('/');const resolved=[stem,stem.replace(/\.js$/,'.ts'),stem+'.ts',stem+'/index.ts'].find(x=>available.has(x));if(resolved&&/\.(ts|html|scss|css|sql|md|json)$/.test(resolved))assert(targetFiles.has(resolved),'missing relative dependency '+resolved);}}
const originalBytes=fs.statSync(out+'.manifest.json').size,compactBytes=Buffer.byteLength(compact);const requestBytes=Buffer.byteLength(JSON.stringify(fixture.requests));const budget=120000;const proposalFloor=compactBytes+requestBytes;const report={pr:fixture.pr,sha:fixture.sha,scenarios,original_json_bytes:originalBytes,compact_bytes:compactBytes,request_bytes:requestBytes,proposal_minimum_bytes:proposalFloor,budget_bytes:budget,remaining_bytes:budget-proposalFloor,source_files:targetFiles.size,sql_excerpts:sqlKeys.size,integrity:'selected_source_and_lexical_sql_closure_verified',unresolved_sql:manifest.sql_selection.unresolved,budget_floor_pass:proposalFloor<=budget};console.log('CONTEXT_PREFLIGHT '+JSON.stringify(report));fs.writeFileSync(out+'.report.json',JSON.stringify(report,null,2));assert(report.budget_floor_pass,'mandatory context + requests exceeds budget');
