import assert from 'node:assert/strict';
import test from 'node:test';
import { adminDestination, authFailure, validateLogin, validateReset } from '../src/app/auth-model.ts';

test('validates required login fields and accepts a recovery request without a password', () => {
  assert.deepEqual(validateLogin('', ''), { email: 'Informe seu e-mail.', password: 'Informe sua senha.' });
  assert.ok(validateLogin('ana@').email);
  assert.deepEqual(validateLogin('ana@example.test'), { email: '', password: '' });
});

test('checks the password minimum and matching confirmation', () => {
  assert.equal(validateReset('1234567', '1234567').password, 'A senha precisa ter pelo menos 8 caracteres.');
  assert.equal(validateReset('12345678', '12345679').confirm, 'As senhas não conferem. Digite a mesma senha nos dois campos.');
  assert.deepEqual(validateReset('12345678', '12345678'), { password: '', confirm: '' });
});

test('keeps administrative deep links and rejects external or unrelated destinations', () => {
  assert.equal(adminDestination('/admin/funcionarios?status=ativos#lista'), '/admin/funcionarios?status=ativos#lista');
  assert.equal(adminDestination('/admin/terminais/terminal-1'), '/admin/terminais/terminal-1');
  for (const destination of ['//external.test/admin', 'https://external.test/admin', '/admin\\external.test',
    '/admin/../terminal', '/admin%2f..%2fterminal', '/terminal', '/administrator', null]) {
    assert.equal(adminDestination(destination), '/admin');
  }
});

test('distinguishes invalid credentials, missing connectivity and unavailable auth', () => {
  assert.equal(authFailure({ status: 400, code: 'invalid_credentials' }), 'invalid');
  assert.equal(authFailure({ status: 429 }), 'limited');
  assert.equal(authFailure({ status: 0, name: 'AuthRetryableFetchError' }), 'network');
  assert.equal(authFailure({ status: 503, name: 'AuthRetryableFetchError' }), 'unavailable');
});
