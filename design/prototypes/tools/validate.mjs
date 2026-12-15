#!/usr/bin/env node
// Valida a consistência do repositório de design:
//  - manifest.json contra o schema
//  - cada spec existe e o front matter (id, version, status) bate com o manifesto
//  - todo data-testid citado nas specs existe no código do protótipo
//  - tela aprovada tem referências para todos os estados
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'); // pasta design/
const read = p => readFileSync(join(ROOT, p), 'utf8');
const errors = [];
const manifest = JSON.parse(read('manifest.json'));

const ajv = new Ajv({ allErrors: true, strict: false }); addFormats(ajv);
const validate = ajv.compile(JSON.parse(read('manifest.schema.json')));
if (!validate(manifest)) errors.push(...validate.errors.map(e => `manifesto ${e.instancePath} ${e.message}`));

const code = readdirSync(join(ROOT, 'prototypes/js')).map(f => read('prototypes/js/' + f)).join('\n') + read('prototypes/index.html');
const frontMatter = txt => { const m = txt.match(/^---\n([\s\S]*?)\n---/); if (!m) return {}; return Object.fromEntries(m[1].split('\n').map(l => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')])); };

for (const item of [...(manifest.foundations || []), ...manifest.screens]) {
  const specPath = item.spec.split('#')[0];
  if (!existsSync(join(ROOT, specPath))) { errors.push(`${item.id}: spec ausente ${specPath}`); continue; }
  const spec = read(specPath);
  if (item.spec.includes('#')) continue; // seção de um arquivo compartilhado
  const fm = frontMatter(spec);
  if (fm.id && fm.id !== item.id) errors.push(`${item.id}: front matter id=${fm.id}`);
  if (fm.version && fm.version !== item.version) errors.push(`${item.id}: versão da spec ${fm.version} ≠ manifesto ${item.version}`);
  if (fm.status && fm.status !== item.status) errors.push(`${item.id}: status da spec ${fm.status} ≠ manifesto ${item.status}`);
  for (const [, tid] of spec.matchAll(/`([a-z][a-z0-9-]*\.[a-z0-9.\-<>]+)`/g)) {
    if (!/^(term|t01|t02|t03|auth|shell|nav|dash|emp-list|emp-detail|emp-new|pin|row-menu|modal|toast|trm-list|trm-detail|trm-new|revoke|state|proto|t04|t05|t06|t07|t08|t09|t10|t11|op|oplist|stock-list|stock-detail|mov-list|mov|ds|code-reader|prod-list|prod-detail|prod-form|pres|code|cat-refs)\b/.test(tid)) continue;
    const base = tid.replace(/\.<[^>]+>$/, '').replace(/\.(administrator|stock_manager|operator|painel|funcionarios|terminais)$/, '');
    if (!code.includes(base)) errors.push(`${item.id}: data-testid "${tid}" citado na spec não existe no protótipo`);
  }
  if (item.status === 'approved') for (const s of item.states) for (const vp of s.viewports) {
    const ref = `screens/${item.id}/${s.id}--${vp}.png`;
    if (!existsSync(join(ROOT, ref))) errors.push(`${item.id}: referência ausente ${ref}`);
  }
}
if (errors.length) { console.error('Problemas encontrados:\n  ' + errors.join('\n  ')); process.exit(1); }
console.log(`manifesto, specs, test ids e referências consistentes (${manifest.screens.length} telas)`);
