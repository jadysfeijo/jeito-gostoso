#!/usr/bin/env node
// Gera artefatos derivados a partir das fontes únicas:
//   design-system/tokens.json      -> prototypes/styles/tokens.css + design-system/tokens.flat.json
//   specifications/fixtures.json  -> prototypes/js/fixtures.js
// Uso: node prototypes/tools/build.mjs [--check]   (--check falha se os gerados estiverem desatualizados)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'); // pasta design/
const CHECK = process.argv.includes('--check');
const read = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
let stale = [];
const out = (p, content) => {
  const full = join(ROOT, p);
  if (CHECK) { if (!existsSync(full) || readFileSync(full, 'utf8') !== content) stale.push(p); return; }
  writeFileSync(full, content);
  console.log('gerado', p);
};

// ---------- tokens ----------
const tokens = read('design-system/tokens.json');
const flat = {};
const walk = (node, path) => {
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith('$')) continue;
    if (v && typeof v === 'object' && '$value' in v) flat[[...path, k].join('.')] = v;
    else if (v && typeof v === 'object') walk(v, [...path, k]);
  }
};
walk(tokens, []);
const resolve = (val, seen = new Set()) => {
  if (typeof val === 'string') {
    const m = val.match(/^\{(.+)\}$/);
    if (m) {
      if (seen.has(m[1])) throw new Error('referência circular: ' + m[1]);
      const t = flat[m[1]];
      if (!t) throw new Error('token não encontrado: ' + m[1]);
      return resolve(t.$value, new Set([...seen, m[1]]));
    }
    return val;
  }
  return val;
};
const cssValue = v => {
  const r = resolve(v);
  if (Array.isArray(r)) return r.map(f => (/\s/.test(f) && !f.startsWith('-') ? `"${f}"` : f)).join(',');
  return String(r);
};
const rootVars = [], termVars = [];
for (const [path, t] of Object.entries(flat)) {
  if (!t.cssVar) continue;
  const line = `  ${t.cssVar}:${cssValue(t.$value)};`;
  (path.startsWith('terminal.') ? termVars : rootVars).push(line);
}
const header = '/* GERADO por prototypes/tools/build.mjs a partir de design-system/tokens.json. Não edite à mão. */\n';
out('prototypes/styles/tokens.css', `${header}:root{\n${rootVars.join('\n')}\n}\n.term{\n${termVars.join('\n')}\n}\n`);
const flatOut = Object.fromEntries(Object.entries(flat).map(([p, t]) => [p, { value: resolve(t.$value), cssVar: t.cssVar ?? null, type: t.$type ?? null }]));
out('design-system/tokens.flat.json', JSON.stringify({ $generatedFrom: 'design-system/tokens.json', version: tokens.$version, tokens: flatOut }, null, 2) + '\n');

// ---------- fixtures ----------
const fixtures = read('specifications/fixtures.json');
out('prototypes/js/fixtures.js', `/* GERADO por prototypes/tools/build.mjs a partir de specifications/fixtures.json. Não edite à mão. */\nconst FIXTURES=Object.freeze(${JSON.stringify(fixtures)});\n`);

if (CHECK) {
  if (stale.length) { console.error('Arquivos gerados desatualizados:\n  ' + stale.join('\n  ') + '\nRode: npm run build'); process.exit(1); }
  console.log('tokens e fixtures em dia');
}
