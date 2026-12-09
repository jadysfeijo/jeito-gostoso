// Static server for the UI tests: serves an Angular build with SPA fallback and points the app at
// fake backend hosts (tests intercept them with page.route), so no real Supabase or API is reached.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [dir, port] = process.argv.slice(2);
const root = path.resolve(dir);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const meta = { 'jg-supabase-url': 'http://supabase.test', 'jg-supabase-public-key': 'ui-test-public-key', 'jg-api-base': 'http://api.test' };
const index = () => {
  let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const [name, value] of Object.entries(meta)) html = html.replace(new RegExp(`(<meta name="${name}" content=")[^"]*(")`), `$1${value}$2`);
  return html;
};
http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.join(root, url);
  if (file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isFile() && !file.endsWith('index.html')) {
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(index());
}).listen(Number(port), '127.0.0.1');
