import assert from 'node:assert/strict';
// Split trusted PostgreSQL migrations without breaking dollar-quoted bodies,
// comments or quoted literals. Selection is lexical, not a SQL execution plan.
export function splitSql(s){
 let start=0,i=0,quote='',depth=0;const out=[];
 while(i<s.length){
  if(depth){if(s.startsWith('/*',i)){depth++;i+=2;}else if(s.startsWith('*/',i)){depth--;i+=2;}else i++;continue;}
  if(quote){if(quote==="'"||quote==='"'){if(s[i]===quote){if(s[i+1]===quote){i+=2;continue;}quote='';}i++;continue;}if(s.startsWith(quote,i)){i+=quote.length;quote='';}else i++;continue;}
  if(s.startsWith('--',i)){const j=s.indexOf('\n',i);i=j<0?s.length:j+1;continue;}
  if(s.startsWith('/*',i)){depth=1;i+=2;continue;}
  if(s[i]==="'"||s[i]==='"'){quote=s[i++];continue;}
  if(s[i]==='$'){const m=s.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/);if(m){quote=m[0];i+=quote.length;continue;}}
  if(s[i++]===';'){out.push({offset:start,text:s.slice(start,i)});start=i;}
 }
 assert(!quote&&!depth,'unsupported SQL quoting');
 if(s.slice(start).trim())out.push({offset:start,text:s.slice(start)});
 return out;
}
const clean=s=>s.replace(/^(?:\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*/,'');
const names=s=>[...new Set([...s.matchAll(/\b(?:public|jg_private)\s*\.\s*([a-z_][a-z0-9_]*)\b/gi)].map(m=>m[0].replace(/\s/g,'').toLowerCase()))];
const name='((?:public|jg_private)\\.[a-z_][a-z0-9_]*)';
const decl=new RegExp('^CREATE\\s+(?:OR\\s+REPLACE\\s+)?(?:FUNCTION|TABLE|TYPE|VIEW|SEQUENCE)\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?'+name,'i');
const modify=new RegExp('^(?:ALTER|DROP)\\s+(?:FUNCTION|TABLE|TYPE|VIEW|SEQUENCE)\\s+(?:IF\\s+EXISTS\\s+)?'+name,'i');
const attach=new RegExp('^CREATE\\s+(?:UNIQUE\\s+)?(?:INDEX|POLICY|TRIGGER)\\b[\\s\\S]*?\\bON\\s+'+name,'i');
const grant=new RegExp('^(?:GRANT|REVOKE)\\b[\\s\\S]*?\\bON\\s+(?:FUNCTION\\s+|TABLE\\s+|SEQUENCE\\s+)?'+name,'i');
const seedAdmin=['public.jg_is_admin','jg_private.bootstrap_first_admin'];
export function selectSql(files,request,security){
 assert(request&&Array.isArray(request.required_checks)&&request.required_checks.length===1,'one scenario required');
 const statements=files.flatMap(f=>splitSql(f.content).map(s=>{const sql=clean(s.text);const primary=(sql.match(decl)||sql.match(modify)||sql.match(attach)||sql.match(grant))?.[1]?.toLowerCase();return {...s,path:f.path,primary,refs:names(sql),global:/^(?:BEGIN;|COMMIT;|CREATE\s+(?:SCHEMA|EXTENSION)\b|ALTER\s+DEFAULT\s+PRIVILEGES\b|(?:GRANT|REVOKE)\b[\s\S]*?\b(?:SCHEMA|ALL\s+(?:TABLES|FUNCTIONS|SEQUENCES)\s+IN\s+SCHEMA)\b|DO\s+\$)/i.test(sql)};}));
 const defined=new Set(statements.filter(s=>decl.test(clean(s.text))).map(s=>s.primary));
 const needed=new Set(seedAdmin);const unresolved=[];
 const requested=Array.isArray(request.objects)?request.objects:[];const check=request.required_checks[0];
 if(security){
  const scenario=check.toLowerCase();
  const groups=/ac03$/i.test(request.criterion_id)?['public.jg_admit_pin_attempt','public.jg_record_pin_failure','public.jg_pin_blocked_until','public.jg_terminal_id','public.jg_server_get_pin_credential','public.jg_prepare_operation']:['public.jg_admin_begin_pin_change','public.jg_server_set_employee_pin','public.jg_server_get_pin_credential','public.jg_admin_create_employee','public.jg_prepare_operation','public.jg_issue_operation_authorization','public.jg_execute_reference_check','public.jg_terminal_id'];
  for(const n of groups)needed.add(n);
  for(const n of requested)if(typeof n==='string'&&scenario.includes(n.split('.').at(-1).toLowerCase()))needed.add(n.toLowerCase());
  // Synthetic terminal/employee setup and operation authorization are dependencies.
  for(const n of ['public.jg_admin_create_terminal','public.jg_admin_create_terminal_enrollment','public.jg_activate_terminal','public.jg_admin_set_employee_role','jg_private.employee_credentials'])needed.add(n);
 }else{
  // Supabase Auth recovery/session objects are managed by GoTrue, not by the
  // project migrations. Include the real admin bootstrap/authorization closure.
  for(const n of requested)if(typeof n==='string'&&defined.has(n.toLowerCase()))needed.add(n.toLowerCase());
 }
 for(const n of names(check))if(defined.has(n))needed.add(n);
 for(const n of requested)if(typeof n==='string'&&!defined.has(n.toLowerCase()))unresolved.push(n);
 for(const n of seedAdmin)assert(defined.has(n),'required fixture SQL definition missing');
 const picked=new Set();
 let change=true;while(change){change=false;for(const s of statements){
  if(picked.has(s))continue;
  // Unknown DDL that refers to selected symbols is retained conservatively.
  if(s.global||needed.has(s.primary)||(!s.primary&&s.refs.some(n=>needed.has(n)))){
   picked.add(s);change=true;
   // Global ownership/default-grant DO blocks are context, not dependency roots.
   if(!s.global)for(const n of s.refs)if(defined.has(n))needed.add(n);
  }
 }}
 const entries=statements.filter(s=>picked.has(s)).map(({path,offset,text})=>({path,offset,text}));
 assert(entries.length>0,'no baseline excerpts');
 return {entries,objects:[...needed].sort(),unresolved,method:'ordered lexical dependency closure; native auth is not project SQL; no guarantee for dynamic SQL'};
}
export function selfTest(){
 const files=[{path:'001.sql',content:"CREATE TABLE public.users_x (id int); CREATE TABLE public.other_x (id int); CREATE FUNCTION public.jg_is_admin() RETURNS bool AS $$ SELECT 1 FROM public.users_x; $$ LANGUAGE sql; CREATE FUNCTION jg_private.bootstrap_first_admin() RETURNS void AS $f$ BEGIN PERFORM public.jg_is_admin(); END; $f$ LANGUAGE plpgsql; GRANT SELECT ON public.users_x TO authenticated; CREATE FUNCTION public.other_fn() RETURNS void AS $$ SELECT 1 FROM public.other_x; $$ LANGUAGE sql;"}];
 const a=selectSql(files,{criterion_id:'A01-AC13',objects:['public.password_reset_requests'],required_checks:['Recovery']},false);
 assert(a.entries.some(x=>x.text.includes('CREATE TABLE public.users_x')));
 assert(a.entries.some(x=>x.text.includes('GRANT SELECT')));
 assert(!a.entries.some(x=>x.text.includes('CREATE TABLE public.other_x')));
 assert(a.unresolved.includes('public.password_reset_requests'));
 assert.equal(splitSql("/* x; /* z; */ */ SELECT 'a;''b'; SELECT $$x;y$$;").length,2);
 console.log('SQL context selection assertions passed');
}
if(process.argv[2]==='self-test')selfTest();
