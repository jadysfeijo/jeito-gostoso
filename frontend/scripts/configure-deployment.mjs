import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export function configureHtml(html, env) {
  const settings = {
    'supabase-url': env.SUPABASE_URL?.trim(),
    'supabase-public-key': env.SUPABASE_PUBLIC_KEY?.trim(),
    'api-base': env.API_BASE_URL?.trim(),
  };
  for (const [name, value] of Object.entries(settings)) {
    if (!value) throw new Error('Missing public deployment setting: ' + name);
  }
  // This deployment is intentionally restricted to the homologation environment.
  // Do not silently point a public test application at production.
  const expected = {
    'supabase-url': 'https://uxdlobvqebropitefkdm.supabase.co',
    'api-base': 'https://backend-homologacao-44c2c7ba.up.railway.app',
  };
  for (const [name, origin] of Object.entries(expected)) {
    if (settings[name].replace(/\/$/, '') !== origin) {
      throw new Error('Unexpected homologation endpoint: ' + name);
    }
    settings[name] = origin;
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(settings['supabase-public-key'])) {
    throw new Error('Only a Supabase publishable key is allowed in the browser');
  }
  for (const [name, value] of Object.entries(settings)) {
    const pattern = new RegExp('<meta\\s+name=["\\\']jg-' + name + '["\\\']\\s+content=(?:"[^"]*"|\\\'[^\\\']*\\\'|[^\\s>]+)\\s*/?>', 'g');
    if ([...html.matchAll(pattern)].length !== 1) throw new Error('Missing or duplicate deployment meta tag: ' + name);
    const escaped = value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    html = html.replace(pattern, () => '<meta name="jg-' + name + '" content="' + escaped + '">');
  }
  return html;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const file = new URL('../dist/jeito-gostoso/browser/index.html', import.meta.url);
  const html = readFileSync(file, 'utf8');
  writeFileSync(file, configureHtml(html, process.env), 'utf8');
  console.log('Public homologation configuration injected into Angular build.');
}
