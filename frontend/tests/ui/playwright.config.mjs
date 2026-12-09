// UI tests: real Angular builds in headless Chromium.
//  - fixture build (http://127.0.0.1:4311): screens with the design fixtures, no login;
//  - app build (http://127.0.0.1:4310): real app, backend calls go to http://supabase.test and http://api.test
//    and must be answered in the test with page.route (helpers in ./helpers.mjs).
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.ui.spec.mjs',
  timeout: 30_000,
  retries: 0,
  workers: 2,
  reporter: [['list'], ['./report.mjs']],
  use: { browserName: 'chromium', headless: true, viewport: { width: 1280, height: 800 } },
  webServer: [
    { command: 'node tests/ui/serve.mjs dist/jeito-gostoso/browser 4310', url: 'http://127.0.0.1:4310/', reuseExistingServer: false, cwd: '../..' },
    { command: 'node tests/ui/serve.mjs dist/jeito-gostoso-fixture/browser 4311', url: 'http://127.0.0.1:4311/', reuseExistingServer: false, cwd: '../..' },
  ],
});
