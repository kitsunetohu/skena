// Run with npm run test:canvas
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseCanvas } from './.build/canvasIo.mjs';
import { searchCards, noteExcerpt, isFreeCanvas, moveCards, cardColor, groupSelection, ungroupSelection, expandSelection, duplicateSelection, alignSelection } from './.build/freeCanvas.mjs';

test('search previews show the literal match in context and preserve card order', () => {
  const nodes = [{ id: 'long', type: 'text', text: '前言'.repeat(100) + '这里是[C++]示例' },
    { id: 'empty', type: 'group' }, ...board.nodes];
  const [hit] = searchCards(nodes, ' [c++] ');
  assert.ok(hit.before.startsWith('…') && hit.before.endsWith('这里是'));
  assert.equal(hit.match, '[C++]');
  assert.equal(hit.after, '示例');
  assert.equal(searchCards(nodes, '')[1].after, '未命名');
  assert.deepEqual(searchCards(nodes, '研究').map(n => n.id), ['g']);
  assert.deepEqual(searchCards(nodes, '原话').map(n => n.id), ['f']);
  assert.deepEqual(searchCards(nodes, 'JSONCANVAS').map(n => n.id), ['l']);
  assert.deepEqual(searchCards(nodes, '.*'), []);
});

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

test('nested grouping preserves geometry, z-order and memberships on ungroup', () => {
  const c = read();
  const nested = groupSelection(c, ['n', 'f'], 'inner', '内组');
  assert.deepEqual(nested.nodes.map(n => n.id), ['g', 'inner', 'n', 'f', 'l']);
  assert.deepEqual(expandSelection(nested, ['g', 'n', 'missing']), ['g', 'inner', 'n', 'f']);
  assert.deepEqual(ungroupSelection(nested, ['inner', 'n']), c);
  const parent = groupSelection(c, ['g', 'l'], 'outer', '父组');
  assert.deepEqual(expandSelection(parent, ['outer']), ['outer', 'g', 'n', 'f', 'l']);
  assert.deepEqual(c, read());
});

test('ungroup retains child wires, old section metadata and the free view', () => {
  const c = read();
  c.metadata = { sections: [{ id: 's' }] };
  const inside = { id: 'inside', fromNode: 'n', toNode: 'f' };
  c.edges.push(inside);
  const result = ungroupSelection(c, ['g', 'n']);
  assert.deepEqual(result.nodes, c.nodes.slice(1));
  assert.deepEqual(result.edges, [inside]);
  assert.deepEqual(result.metadata, c.metadata);
  assert.ok(isFreeCanvas(parseCanvas(JSON.stringify(result))));
});

test('duplication remaps only internal edges, keeps extension fields and omits duplicate labels', () => {
  const c = read();
  c.nodes[1].nodeLabel = 'N1';
  c.edges.push({ ...c.edges[0], id: 'inner', fromNode: 'n', toNode: 'f' });
  let id = 0;
  const { canvas, ids } = duplicateSelection(c, ['g', 'f'], () => String(++id), 800, -50);
  assert.deepEqual(ids, ['1', '2', '3']);
  assert.equal(canvas.nodes[5].nodeLabel, undefined);
  assert.equal(canvas.nodes[6].subpath, '#玩家');
  assert.equal(canvas.nodes[5].x, 800);
  assert.equal(canvas.nodes[5].y, -50);
  assert.deepEqual(canvas.edges.slice(2), [{ ...c.edges[1], id: '4', fromNode: '2', toNode: '3' }]);
  assert.equal(c.nodes[1].nodeLabel, 'N1');
});

test('alignment and packing treat group and nested cards as one object', () => {
  const c = groupSelection(read(), ['n', 'f'], 'inner', 'nested');
  for (const mode of ['row', 'column', 'grid', 'left', 'right', 'top', 'bottom', 'center', 'middle', 'width', 'height']) {
    const [g, inner, n, f, l] = alignSelection(c, c.nodes.map(n => n.id), mode).nodes;
    assert.equal(n.x - g.x, 80, mode);
    assert.equal(n.y - g.y, 60, mode);
    assert.equal(f.x - n.x, 250, mode);
    assert.equal(inner.x - g.x, 56, mode);
    assert.equal(inner.width, c.nodes[1].width, mode);
    if (mode === 'width' || mode === 'height') assert.equal(l[mode], g[mode]);
    if (mode === 'row') assert.deepEqual([l.y, l.x - g.x - g.width], [g.y, 48]);
    if (mode === 'column') assert.deepEqual([l.x, l.y - g.y - g.height], [g.x, 48]);
    if (mode === 'right') assert.equal(l.x + l.width, g.x + g.width);
    if (mode === 'bottom') assert.equal(l.y + l.height, g.y + g.height);
  }
});

test('three separate cards distribute with equal gaps and pack into a grid', () => {
  const c = read();
  c.nodes.shift();
  c.nodes[2].x = 600;
  c.nodes[1].y = 250;
  c.nodes[2].y = 500;
  const ids = ['n', 'f', 'l'];
  for (const [mode, axis, size] of [['horizontal', 'x', 'width'], ['vertical', 'y', 'height']]) {
    const [a, b, d] = alignSelection(c, ids, mode).nodes;
    assert.equal(b[axis] - a[axis] - a[size], d[axis] - b[axis] - b[size]);
  }
  const [a, b, d] = alignSelection(c, ids, 'grid').nodes;
  assert.equal(a.x, d.x);
  assert.equal(a.y, b.y);
  assert.ok(d.y > a.y + a.height);
});

test('note cards resolve headings and paragraphs without matching fenced examples', () => {
  const note = '# A\r\n~~~md\r\n## B\r\n~~~\r\n## B\r\n正文 ^b\r\n### 子标题\r\n补充\r\n## C\r\n结束';
  assert.equal(noteExcerpt(note, '#B'), '## B\n正文 ^b\n### 子标题\n补充');
  assert.equal(noteExcerpt(note, '#^b'), '正文');
  assert.equal(noteExcerpt(note, '#missing'), note);
  assert.equal(noteExcerpt('段落\n\n^block', '#^block'), '段落');
});
