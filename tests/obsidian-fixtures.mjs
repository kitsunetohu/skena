import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('./fixtures/obsidian-canvas/', import.meta.url);
const load = name => JSON.parse(readFileSync(new URL(name + '.canvas', root), 'utf8'));
const contains = (a, b) => b.x >= a.x && b.y >= a.y &&
  b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;

test('public canvas examples contain no personal paths or contact details', () => {
  const privateData = /(?:(?<![a-z])[a-z]:[\\/]|file:\/\/|\/(?:Users|home)\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|(?<!\d)1[3-9]\d{9}(?!\d))/i;
  for (const file of readdirSync(root)) {
    if (!/\.(?:canvas|svg|md)$/i.test(file)) continue;
    const text = readFileSync(new URL(file, root), 'utf8');
    // Report only the filename, not the matching content, in public CI logs.
    assert.ok(!privateData.test(text), 'Check public example: ' + file);
  }
});

for (const name of ['01-garden', '02-media', '03-topology', '05-stargazing']) {
  test(name + ' has complete nodes, distinct IDs, valid connections and no unintended overlaps', () => {
    const { nodes, edges } = load(name);
    const ids = new Set(nodes.map(n => n.id));
    assert.equal(new Set([...nodes, ...edges].map(n => n.id)).size, nodes.length + edges.length);
    for (const item of [...nodes, ...edges]) {
      assert.match(item.id, /^[a-f0-9]{16}$/);
      assert.match(item.color, /^([1-6]|#[a-f0-9]{6})$/i);
    }
    for (const [index, n] of nodes.entries()) {
      assert.ok([n.x, n.y, n.width, n.height].every(Number.isInteger));
      assert.ok(n.width > 0 && n.height > 0);
      const field = { text: 'text', file: 'file', link: 'url', group: 'label' }[n.type];
      assert.ok(n[field]);
      for (const other of nodes.slice(index + 1)) {
        const separated = n.x + n.width <= other.x || other.x + other.width <= n.x ||
          n.y + n.height <= other.y || other.y + other.height <= n.y;
        assert.ok(separated || (n.type === 'group' && contains(n, other)), n.id + ' overlaps ' + other.id);
      }
    }
    for (const e of edges) {
      assert.ok(ids.has(e.fromNode) && ids.has(e.toNode));
      assert.notEqual(e.fromNode, e.toNode);
      for (const side of [e.fromSide, e.toSide]) assert.match(side, /^(top|bottom|left|right)$/);
      for (const end of [e.fromEnd, e.toEnd]) assert.match(end, /^(none|arrow)$/);
    }
  });
}

test('collaboration fixture exposes a pending task as Markdown with a direct link', () => {
  const { nodes, edges } = load('04-collaboration');
  const note = nodes.find(n => n.text.startsWith('## 💬 @agent [ ]'));
  assert.ok(note);
  assert.ok(edges.some(e => e.toNode === note.id && e.fromNode === nodes[0].id && e.label === '批注'));
});

test('nested group retains two child groups, four cards and a cross-group edge', () => {
  const { nodes, edges } = load('01-garden');
  const [outer, first, second, proposal] = nodes;
  assert.ok(outer.x < 0 && outer.y < 0);
  assert.deepEqual(nodes.slice(1).filter(n => contains(outer, n) && n.type === 'group'), [first, second]);
  for (const [g, count] of [[outer, 4], [first, 2], [second, 2], [proposal, 2]]) {
    assert.equal(nodes.filter(n => n.type === 'text' && contains(g, n)).length, count);
  }
  assert.ok(edges.some(e => e.fromNode === second.id && e.toNode === proposal.id && e.label.length >= 12));
});

test('media dependencies and all four arrow combinations are present', () => {
  const { nodes, edges } = load('02-media');
  const [note, image, task, link] = nodes;
  assert.ok(readFileSync(new URL(note.file, root), 'utf8').includes('# ' + note.subpath.slice(1)));
  assert.match(readFileSync(new URL(image.file, root), 'utf8'), /<svg\s/);
  assert.match(task.text, /- \[x\]/);
  assert.equal(new URL(link.url).protocol, 'https:');
  assert.equal(new Set(edges.map(e => e.fromEnd + '/' + e.toEnd)).size, 4);
});

test('large graph has eight linked twelve-stage paths and 21 cross-links', () => {
  const { nodes, edges } = load('03-topology');
  assert.equal(nodes.length, 96);
  assert.equal(edges.filter(e => e.label === '拼接').length, 21);
  assert.equal(edges.length, 109);
  for (let i = 0; i < nodes.length; i++) {
    if (i % 12) assert.ok(edges.some(e => e.fromNode === nodes[i - 1].id && e.toNode === nodes[i].id));
  }
});
