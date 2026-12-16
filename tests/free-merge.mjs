import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeFree } from './.build/freeMerge.mjs';

const a = { id: 'a', text: 'A', x: 0 }, b = { id: 'b', text: 'B' };
const base = { nodes: [a, b], edges: [], custom: { keep: true } };
const board = (...nodes) => ({ ...base, nodes });
const local = { ...a, text: 'draft' }, remote = { ...b, text: 'remote' };
const wire = { id: 'e', fromNode: 'a', toNode: 'b' };

test('merge independent edits and preserve unknown fields', () => {
  const theirs = { ...board({ x: 0, text: 'A', id: 'a' }, remote), extra: 9 };
  assert.deepEqual(mergeFree(base, board(local, b), theirs), { ...board(local, remote), extra: 9 });
});
test('identical changes need no rewrite', () => {
  const next = board(local, b);
  assert.equal(mergeFree(base, structuredClone(next), next), next);
});
test('different edits on one card or a deletion against an edit stop saving', () => {
  for (const other of [board({ ...a, x: 2 }, b), board(b)]) {
    assert.equal(mergeFree(base, board(local, b), other), null);
    assert.equal(mergeFree(base, other, board(local, b)), null);
  }
});
test('additions, deletions and independent wire changes compose', () => {
  const c = { id: 'c' };
  assert.deepEqual(mergeFree(base, board(a), board(a, b, c)), board(a, c));
  assert.deepEqual(mergeFree(base, board(local,b), { ...base, edges: [wire] }),
    { ...board(local,b), edges: [wire] });
  assert.equal(mergeFree(base, board(a), { ...base, edges: [wire] }), null);
});
test('conflicting wire, duplicate id or incompatible metadata stops saving', () => {
  const wired = { ...base, edges: [wire] };
  const label = text => ({ ...wired, edges: [{ ...wire, label: text }] });
  assert.equal(mergeFree(wired, label('x'), label('y')), null);
  assert.equal(mergeFree(base, board(a,a), base), null);
  assert.equal(mergeFree(base, { ...base, custom: 0 }, { ...base, custom: 1 }), null);
});
