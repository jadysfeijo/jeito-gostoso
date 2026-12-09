import test from 'node:test';
import assert from 'node:assert/strict';
import { configureHtml } from '../scripts/configure-deployment.mjs';

const html = '<meta name="jg-supabase-url" content=" "><meta name="jg-supabase-public-key" content=" "><meta name="jg-api-base" content=" ">';
const env = {
  SUPABASE_URL: 'https://uxdlobvqebropitefkdm.supabase.co',
  SUPABASE_PUBLIC_KEY: 'sb_publishable_fake_test_key',
  API_BASE_URL: 'https://backend-homologacao-44c2c7ba.up.railway.app',
};

test('injects only the three public homologation settings', () => {
  const result = configureHtml(html, { ...env, SUPABASE_SERVICE_ROLE_KEY: 'never-embed' });
  for (const value of Object.values(env)) assert.ok(result.includes(value));
  assert.ok(!result.includes('never-embed'));
});
test('rejects missing configuration', () => {
  assert.throws(() => configureHtml(html, { ...env, API_BASE_URL: '' }), /Missing public/);
});
test('rejects private and legacy keys', () => {
  for (const key of ['sb_secret_example', 'eyJ.example.signature']) {
    assert.throws(() => configureHtml(html, { ...env, SUPABASE_PUBLIC_KEY: key }), /publishable key/);
  }
});
test('rejects non-homologation endpoints', () => {
  assert.throws(() => configureHtml(html, { ...env, SUPABASE_URL: 'https://other.supabase.co' }), /Unexpected homologation/);
});
test('rejects missing or duplicate meta tags', () => {
  assert.throws(() => configureHtml('', env), /Missing or duplicate/);
  assert.throws(() => configureHtml(html + html, env), /Missing or duplicate/);
});
test('accepts minified attributes and trailing slash', () => {
  const compact = html.replaceAll('content=" "', 'content=""');
  assert.ok(configureHtml(compact, { ...env, API_BASE_URL: env.API_BASE_URL + '/' }).includes(env.API_BASE_URL));
});
