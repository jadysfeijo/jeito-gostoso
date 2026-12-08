import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.env.QA_WEB_ROOT || '/app/dist/jeito-gostoso/browser';
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const publicKey=process.env.QA_PUBLIC_KEY;
if(!publicKey)throw Error('frontend public key missing');
let index=await fs.readFile(path.join(root,'index.html'),'utf8');
const values={'jg-supabase-url':'http://qa-supabase:8000','jg-supabase-public-key':publicKey,'jg-api-base':'http://qa-backend:3000'};
for(const [name,value] of Object.entries(values)){
 const matches=[...index.matchAll(/<meta\b[^>]*>/gi)].filter(m=>new RegExp('\\bname\\s*=\\s*(?:"'+name+'"|\\x27'+name+'\\x27|'+name+'(?=\\s|\\/?>))','i').test(m[0]));
 if(matches.length!==1)throw Error('frontend meta tag missing or duplicated: '+name);
 const escaped=value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
 index=index.replace(matches[0][0],'<meta name="'+name+'" content="'+escaped+'">');
}
http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://qa-frontend:4200');
  const file=path.resolve(root,'.'+decodeURIComponent(u.pathname));
  if(!file.startsWith(root+'/')&&file!==root){res.writeHead(400).end();return;}
  const ext=path.extname(file);
  if(!ext||ext==='.html'){res.writeHead(200,{'content-type':mime['.html']});res.end(index);return;}
  const data=await fs.readFile(file);res.writeHead(200,{'content-type':mime[ext]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404).end();}
}).listen(4200,'0.0.0.0');
