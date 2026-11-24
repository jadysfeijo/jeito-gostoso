import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
test('Angular bootstrap points to the root component', () => {
  assert.match(main, /bootstrapApplication\(AppComponent\)/);
  assert.match(main, /selector: 'jg-root'/);
});
