import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { api } from './fixture';

export async function dashboardServer(root: string, authenticated = false) {
  const server = createServer(async (request, response) => {
    try {
      const path = new URL(request.url!, 'http://localhost').pathname;
      if (path === '/admin/me') {
        const token = request.headers.authorization?.replace(/^Bearer /, '');
        const result = await api('GET', path, token);
        response.writeHead(result.status, { 'Content-Type': 'application/json' }).end(result.text);
        return;
      }
      const asset = path.endsWith('.js') || path.endsWith('.css');
      let content = await readFile(join(root, asset ? path : 'index.html'), 'utf8');
      if (!asset && authenticated) {
        content = content
          .replace('name="jg-supabase-url" content=""', `name="jg-supabase-url" content="http://${request.headers.host}"`)
          .replace('name="jg-supabase-public-key" content=""', 'name="jg-supabase-public-key" content="browser-test"');
      }
      response.writeHead(200, {
        'Content-Type': path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html',
      }).end(content);
    } catch {
      response.writeHead(500).end();
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a loopback server address');
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  };
}

export async function dashboardBrowser(width: number, script = '') {
  const profile = await mkdtemp(join(tmpdir(), 'jg-dashboard-'));
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  const browser = spawn('sh', ['-c', 'exec "$(command -v google-chrome || command -v chromium || command -v chromium-browser)" "$@"',
    'dashboard-browser', '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-pipe',
    `--user-data-dir=${profile}`, '--no-first-run', '--disable-background-networking', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const input = browser.stdio[3] as Writable;
  const output = browser.stdio[4] as Readable;
  const fail = (error: Error) => {
    for (const call of pending.values()) call.reject(error);
    pending.clear();
  };
  browser.on('error', fail);
  browser.on('exit', (code, signal) => fail(new Error(`Chromium exited (${code ?? signal})`)));
  input.on('error', fail);

  let buffer = '';
  output.setEncoding('utf8');
  output.on('data', (chunk: string) => {
    buffer += chunk;
    let boundary = buffer.indexOf('\0');
    while (boundary !== -1) {
      const { id, result, error } = JSON.parse(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 1);
      const call = pending.get(id);
      pending.delete(id);
      if (error) call?.reject(new Error(error.message));
      else call?.resolve(result);
      boundary = buffer.indexOf('\0');
    }
  });

  let id = 0;
  const send = async (method: string, params = {}, sessionId?: string): Promise<any> => {
    const messageId = ++id;
    const timeout = setTimeout(() => {
      pending.get(messageId)?.reject(new Error(`Chromium did not answer ${method}`));
      pending.delete(messageId);
    }, 5000);
    try {
      return await new Promise((resolve, reject) => {
        pending.set(messageId, { resolve, reject });
        input.write(JSON.stringify({ id: messageId, method, params, sessionId }) + '\0');
      });
    } finally {
      clearTimeout(timeout);
    }
  };
  const stopped = new Promise<void>(resolve => browser.once('close', () => resolve()));
  const close = async () => {
    browser.kill();
    await stopped;
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  };
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const command = (method: string, params = {}) => send(method, params, sessionId);
    await command('Emulation.setDeviceMetricsOverride', { width, height: 900, mobile: false, deviceScaleFactor: 1 });
    await command('Page.addScriptToEvaluateOnNewDocument', { source: `
      var byId = id => document.querySelector('[data-testid="' + id + '"]');
      var all = id => [...document.querySelectorAll('[data-testid="' + id + '"]')];
      var visible = element => Boolean(element?.checkVisibility());
      ${script}
    ` });

    const read = async (expression: string) => {
      const { result, exceptionDetails } = await command('Runtime.evaluate', { expression, returnByValue: true });
      if (exceptionDetails) throw new Error(result.description ?? exceptionDetails.text);
      return result.value;
    };

    return {
      close,
      read,
      navigate: (url: string) => command('Page.navigate', { url }),
      async wait(expression: string) {
        for (let attempt = 0; attempt < 100; attempt++) {
          if (await read(`typeof byId === 'function' && (${expression})`)) return;
          await delay(50);
        }
        throw new Error(`Browser condition did not become true: ${expression}`);
      },
      async escape() {
        for (const type of ['rawKeyDown', 'keyUp']) {
          await command('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        }
      },
      async click(x: number, y: number) {
        for (const type of ['mousePressed', 'mouseReleased']) {
          await command('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
        }
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
