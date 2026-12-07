#!/usr/bin/env node
// Gera (ou confere) as referências visuais a partir do manifest.json.
// Uso:
//   node prototypes/tools/capture.mjs                    gera todas as PNGs em screens/
//   node prototypes/tools/capture.mjs --only A03,A04     só estas telas
//   node prototypes/tools/capture.mjs --status approved  só telas com esse status
//   node prototypes/tools/capture.mjs --check            compara com as PNGs versionadas (falha se diferença > limite)
//   --threshold 0.002                         fração máxima de pixels diferentes no --check (padrão 0,2%)
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { startServer } from './serve.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..'); // pasta design/
const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const CHECK = process.argv.includes('--check');
const ONLY = arg('--only', '')?.split(',').filter(Boolean);
const STATUS = arg('--status', '');
const THRESHOLD = +arg('--threshold', '0.002');
const PORT = +arg('--port', '4311');

const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));
const items = [...(manifest.foundations || []), ...manifest.screens]
  .filter(s => !ONLY.length || ONLY.includes(s.id))
  .filter(s => !STATUS || s.status === STATUS);

const server = await startServer(PORT);
const browser = await chromium.launch();
const browserVersion = browser.version();
const results = []; let failed = 0;

try {
  for (const item of items) {
    for (const state of item.states) {
      for (const vpName of state.viewports) {
        const vp = manifest.viewports[vpName];
        const rel = `screens/${item.id}/${state.id}--${vpName}.png`;
        const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        const view = ['ds', 'terminal'].includes(state.params.view) ? state.params.view : 'app';
        await page.goto(`http://127.0.0.1:${PORT}/?embed=1&view=${view}`);
        await page.evaluate(() => window.JG.ready());
        if (view !== 'ds') await page.evaluate(p => window.JG.apply(p), state.params);
        if (state.action) await page.evaluate(a => window.JG.run(a), state.action);
        await page.evaluate(() => window.JG.ready());
        const buf = await page.screenshot({ fullPage: !!state.fullPage, animations: 'disabled', caret: 'hide' });
        await ctx.close();
        if (errors.length) { failed++; console.error(`✗ ${rel}: erro de script: ${errors[0]}`); continue; }
        const sha256 = createHash('sha256').update(buf).digest('hex');
        const entry = { file: rel, screen: item.id, version: item.version, status: item.status, state: state.id, viewport: vpName, width: vp.width, params: state.params, action: state.action || null, sha256 };
        if (CHECK) {
          const full = join(ROOT, rel);
          if (!existsSync(full)) { failed++; console.error(`✗ ${rel}: referência ausente`); continue; }
          const a = PNG.sync.read(readFileSync(full)), b = PNG.sync.read(buf);
          if (a.width !== b.width || a.height !== b.height) { failed++; console.error(`✗ ${rel}: tamanho mudou ${a.width}x${a.height} → ${b.width}x${b.height}`); continue; }
          const diff = pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.1 });
          const ratio = diff / (a.width * a.height);
          if (ratio > THRESHOLD) { failed++; console.error(`✗ ${rel}: ${(ratio * 100).toFixed(3)}% de pixels diferentes`); }
          else console.log(`✓ ${rel}`);
        } else {
          mkdirSync(dirname(join(ROOT, rel)), { recursive: true });
          writeFileSync(join(ROOT, rel), buf);
          console.log(`gerado ${rel}`);
        }
        results.push(entry);
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}

if (!CHECK && !ONLY.length && !STATUS) {
  const out = { $generatedBy: 'prototypes/tools/capture.mjs', designVersion: manifest.designVersion, browser: `chromium ${browserVersion}`, viewports: manifest.viewports, references: results };
  writeFileSync(join(ROOT, 'screens/screens.lock.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`\n${results.length} referências; índice em screens/screens.lock.json`);
}
if (failed) { console.error(`\n${failed} falha(s).`); process.exit(1); }
