#!/usr/bin/env node
// Servidor estático mínimo para o protótipo (sem dependências).
// Uso: node prototypes/tools/serve.mjs [--port 4300]  ->  http://localhost:4300/
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROTOTYPE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };

export function startServer(port = 4300) {
  const server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = normalize(join(PROTOTYPE_DIR, path));
      if (!file.startsWith(PROTOTYPE_DIR)) { res.writeHead(403).end(); return; }
      await stat(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(await readFile(file));
    } catch { res.writeHead(404).end('não encontrado'); }
  });
  return new Promise(r => server.listen(port, '127.0.0.1', () => r(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port');
  const port = i > 0 ? +process.argv[i + 1] : 4300;
  await startServer(port);
  console.log(`Protótipo em http://localhost:${port}/  (Ctrl+C para sair)`);
  console.log(`Exemplo de captura: http://localhost:${port}/?embed=1&view=app&page=funcionarios`);
}
