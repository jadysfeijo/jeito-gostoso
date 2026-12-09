import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Angular connects the root outlet to the configured routes', () => {
  const main = read('../src/main.ts');
  assert.match(main, /bootstrapApplication\(AppComponent,/);
  assert.match(main, /selector: 'jg-root'/);
  assert.match(main, /<router-outlet\s*\/>/);
  assert.match(main, /provideRouter\(routes, withComponentInputBinding\(\)/);
});

test('Angular consumes the approved design tokens', () => {
  assert.equal(read('../src/styles/tokens.css'), read('../../design/prototypes/styles/tokens.css'));
  assert.match(read('../src/styles.css'), /@import '.\/styles\/tokens.css';/);
});

test('fixture routes are enabled only by explicit Angular configuration', () => {
  const { build, serve } = JSON.parse(read('../angular.json')).projects['jeito-gostoso'].architect;
  assert.equal(serve.defaultConfiguration, 'development');
  assert.deepEqual(build.configurations.fixture.fileReplacements, [{
    replace: 'src/app/environment.routes.ts',
    with: 'src/app/environment.routes.fixture.ts',
  }]);
  assert.match(read('../src/app/environment.routes.ts'), /appRoutes\(false, \{/);
  assert.match(read('../src/app/environment.routes.ts'), /import\('\.\/terminal-list'\)/);
  assert.match(read('../src/app/environment.routes.fixture.ts'), /import\('\.\/terminal-list'\)/);
});

test('fixture records contain only the approved synthetic read fields', () => {
  const source = JSON.parse(read('../../design/specifications/fixtures.json'));
  const records = JSON.parse(read('../src/app/fixtures.ts').match(/export const fixtures = ([\s\S]+) as const;/)[1]);
  assert.deepEqual(records, {
    employees: source.employees.map(({ id, name, active, hasPin, roles }) => ({ id, name, active, hasPin, roles })),
    terminals: source.terminals.map(({ key, name, status }) => ({ key, name, status })),
  });
});
