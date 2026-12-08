import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
export function validateSource(p,key=''){
 assert(p&&typeof p==='object'&&Object.keys(p).length===1&&typeof p.source==='string');
 assert(p.source.length>=100&&Buffer.byteLength(p.source)<=80000);
 assert(!key||!p.source.includes(key));
 assert(!/-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}/.test(p.source));
 return p.source;
}
if(process.argv[2]==='self-test'){
 const good={source:'// '+ 'x'.repeat(100)+'\nexport const value=1;'};assert.equal(validateSource(good),good.source);
 for(const p of [null,{source:null},{source:'short'},{source:good.source,extra:true},{source:good.source+'sk-proj-'+'x'.repeat(30)}])assert.throws(()=>validateSource(p));
 console.log('6 candidate-validator assertions passed');process.exit(0);
}
const [,,input,output]=process.argv;
const raw=fs.readFileSync(input,'utf8');assert(raw.length<=100000);
const code=validateSource(JSON.parse(raw),process.env.OPENAI_API_KEY);
fs.writeFileSync(output,code,{mode:0o600});
const syntax=spawnSync(process.execPath,['--check',output],{stdio:'ignore',timeout:15000});
if(syntax.status!==0){fs.rmSync(output,{force:true});throw Error('invalid candidate syntax');}
