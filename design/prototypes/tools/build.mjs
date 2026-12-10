#!/usr/bin/env node
// Gera artefatos derivados a partir das fontes únicas:
//   design-system/tokens.json      -> prototypes/styles/tokens.css + design-system/tokens.flat.json
//   specifications/fixtures.json  -> prototypes/js/fixtures.js
//   prototypes/js/icons.js        -> design-system/icons/*.svg + design-system/icons/icons.json (para o frontend)
// Uso: node prototypes/tools/build.mjs [--check]   (--check falha se os gerados estiverem desatualizados)
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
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

// ---------- ícones ----------
// Fonte única: o objeto I de prototypes/js/icons.js (geometria estilo Lucide, ISC). Grade 24×24, traço 2, pontas arredondadas, cor = currentColor.
const iconsSrc = readFileSync(join(ROOT, 'prototypes/js/icons.js'), 'utf8');
const iBody = iconsSrc.slice(iconsSrc.indexOf('const I={') + 'const I='.length, iconsSrc.indexOf('\n};', iconsSrc.indexOf('const I={')) + 2);
const ICONS = Function(`return (${iBody});`)();
const kebab = n => n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const ATTR = 'xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
if (!CHECK) mkdirSync(join(ROOT, 'design-system/icons'), { recursive: true });
const names = Object.keys(ICONS).sort();
for (const n of names) out(`design-system/icons/${kebab(n)}.svg`, `<svg ${ATTR}>${ICONS[n]}</svg>\n`);
out('design-system/icons/icons.json', JSON.stringify({
  $generatedFrom: 'prototypes/js/icons.js',
  $comment: 'Ícones do Jeito Gostoso. Use pelo nome (chave). Cada valor é o conteúdo interno do <svg>; aplique os atributos de "svg". Decorativos: aria-hidden="true".',
  license: 'ISC (geometria estilo Lucide) — ver design-system/icons/LICENSE',
  svg: { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
  sizes: { inline: 16, default: 20, admin: 18, terminal: 24, terminalLarge: 34 },
  icons: Object.fromEntries(names.map(n => [n, { file: `${kebab(n)}.svg`, body: ICONS[n] }])),
}, null, 2) + '\n');
if (CHECK) {
  const dir = join(ROOT, 'design-system/icons');
  const extra = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.svg') && !names.some(n => `${kebab(n)}.svg` === f)) : [];
  if (extra.length) stale.push(...extra.map(f => 'design-system/icons/' + f + ' (sem fonte)'));
}

if (CHECK) {
  if (stale.length) { console.error('Arquivos gerados desatualizados:\n  ' + stale.join('\n  ') + '\nRode: npm run build'); process.exit(1); }
  console.log('tokens, fixtures e ícones em dia');
}
