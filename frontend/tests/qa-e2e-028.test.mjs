import test from 'node:test';
import assert from 'node:assert/strict';

// Disposable QA fixture; this branch must never be merged.
test('evidence-only smoke baseline', () => {
  assert.equal([1, 2].length, 2);
});

test('evidence-only empty collection', () => {
  assert.equal([].length, 0);
});
