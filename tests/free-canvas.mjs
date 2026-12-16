// Run with npm run test:canvas
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseCanvas } from './.build/canvasIo.mjs';
import { isFreeCanvas, moveCards, cardColor } from './.build/freeCanvas.mjs';

const board = {
  custom: { plugin: 'retained' },
  nodes: [
    { id: 'g', type: 'group', label: '研究', color: '5', x: -80, y: -60, width: 600, height: 230 },
    { id: 'n', type: 'text', text: '## 问题', color: '#539dbe', x: 0, y: 0, width: 220, height: 145 },
    { id: 'f', type: 'file', file: '访谈/原话.md', subpath: '#玩家', x: 250, y: 0, width: 220, height: 145 },
    { id: 'l', type: 'link', url: 'https://jsoncanvas.org/', x: 460, y: 160, width: 210, height: 130 },
  ],
  edges: [{ id: 'e', fromNode: 'g', toNode: 'l', fromEnd: 'arrow', toEnd: 'none', label: '资料', color: '4' }],
};
const read = () => parseCanvas(JSON.stringify(board));

test('JSON Canvas keeps negative and zero positions, extensions and group edges', () => {
  const c = read();
  assert.ok(isFreeCanvas(c));
  assert.deepEqual(JSON.parse(JSON.stringify(c)), board);
  assert.ok(isFreeCanvas(parseCanvas('')));
  assert.ok(isFreeCanvas(parseCanvas('{}')));
});

test('only the dragged card moves, even when linked', () => {
  const c = read();
  c.nodes = moveCards(c.nodes, new Map([['n', { x: -38, y: 20 }]]));
  const expected = structuredClone(board);
  Object.assign(expected.nodes[1], { x: -38, y: 20 });
  assert.deepEqual(JSON.parse(JSON.stringify(c)), expected);
});

test('moving a group includes contained cards once and leaves partial overlaps alone', () => {
  const moved = moveCards(read().nodes, new Map([['g', { x: -60, y: -50 }], ['n', { x: 20, y: 10 }]]));
  assert.deepEqual(moved.map(n => [n.x, n.y]), [[-60, -50], [20, 10], [270, 10], [460, 160]]);
});

test('old Skena imports with groups stay visible, code and lane boards keep their editor', () => {
  const c = read();
  c.metadata = { sections: [{ id: 's1', y: 0 }] };
  assert.ok(isFreeCanvas(c));
  c.nodes.shift();
  assert.ok(!isFreeCanvas(c));
  assert.ok(!isFreeCanvas({ nodes: [{ type: 'code' }], edges: [] }));
});

test('native presets and hex colours are mapped without arbitrary CSS', () => {
  assert.equal(cardColor('6'), 'var(--card-6)');
  assert.equal(cardColor('#fEac03'), '#fEac03');
  assert.equal(cardColor('invalid'), undefined);
});
