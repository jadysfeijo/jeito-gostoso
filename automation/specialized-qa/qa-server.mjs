import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
const root='/app/dist/jeito-gostoso/browser';
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const index=(await fs.readFile(path.join(root,'index.html'),'utf8')).replace(/(<meta name="jg-supabase-url" content=")[^"]*"/,'$1http://qa-supabase:8000"').replace(/(<meta name="jg-supabase-public-key" content=")[^"]*"/,(_m,p)=>p+process.env.QA_PUBLIC_KEY+'"').replace(/(<meta name="jg-api-base" content=")[^"]*"/,'$1http://qa-backend:3000"');
if(!index.includes('http://qa-supabase:8000')||!index.includes('http://qa-backend:3000')||!index.includes(process.env.QA_PUBLIC_KEY||'MISSING_KEY'))throw Error('frontend local configuration missing');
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
