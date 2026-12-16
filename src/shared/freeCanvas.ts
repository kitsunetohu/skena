import type { CanvasData, CanvasNode } from './types';

// Section-based Skena documents retain their layout engine. A group on an
// imported board can also carry sections seeded by older versions on open.
export function isFreeCanvas(c: CanvasData): boolean {
  const pinned = 'skenaFreeCanvas' in c && c.skenaFreeCanvas === true;
  return (pinned || !c.metadata?.sections?.length || c.nodes.some(n => n.type === 'group'))
    && c.nodes.every(n => ['group', 'text', 'file', 'link'].includes(n.type));
}

export function searchCards(nodes: CanvasNode[], query: string) {
  // Match the original string so case folding cannot shift the highlight.
  const pattern = new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu');
  return nodes.flatMap(n => {
    const text = n.type === 'text' ? n.text : n.type === 'file' ? n.file :
      n.type === 'group' ? n.label ?? '' : n.type === 'link' ? n.url : '';
    const hit = pattern.exec(text);
    if (!hit) return [];
    const start = Math.max(0, hit.index - 8);
    const before = (start ? '…' : '') + text.slice(start, hit.index);
    const end = hit.index + hit[0].length;
    return [{ id: n.id, before, match: hit[0], after: text.slice(end, end + 80) || (!text ? '未命名' : '') }];
  });
}

export function cardColor(value?: string): string | undefined {
  if (!value) return;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^[1-6]$/.test(value)) return 'var(--card-' + value + ')';
}

// Containment is spatial in JSON Canvas. Never persist React Flow parent IDs.
export function moveCards(nodes: CanvasNode[], positions: Map<string, { x: number; y: number }>): CanvasNode[] {
  const groups = nodes.filter(n => n.type === 'group' && positions.has(n.id));
  return nodes.map(n => {
    let p = positions.get(n.id);
    if (!p) {
      const g = groups.find(group => contains(group, n));
      if (!g) return n;
      const target = positions.get(g.id)!;
      p = { x: n.x + target.x - g.x, y: n.y + target.y - g.y };
    }
    return { ...n, x: Math.round(p.x), y: Math.round(p.y) };
  });
}

function contains(group: CanvasNode, n: CanvasNode): boolean {
  return group.x <= n.x && group.y <= n.y &&
    n.x + n.width <= group.x + group.width && n.y + n.height <= group.y + group.height;
}

// A nested group is fully inside its ancestors, so a single pass also finds grandchildren.
export function expandSelection(c: CanvasData, ids: string[]): string[] {
  const selected = new Set(ids);
  const groups = c.nodes.filter(n => n.type === 'group' && selected.has(n.id));
  return c.nodes.filter(n => selected.has(n.id) || groups.some(g => contains(g, n))).map(n => n.id);
}

export function groupSelection(c: CanvasData, ids: string[], id: string, label: string): CanvasData {
  const selected = new Set(ids);
  const cards = c.nodes.filter(n => selected.has(n.id));
  if (!cards.length || c.nodes.some(n => n.id === id)) return c;
  const x = Math.min(...cards.map(n => n.x)) - 24;
  const y = Math.min(...cards.map(n => n.y - (n.type === 'group' ? 32 : 0))) - 24;
  const group: CanvasNode = {
    type: 'group', id, label, x, y,
    width: Math.max(...cards.map(n => n.x + n.width)) + 24 - x,
    height: Math.max(...cards.map(n => n.y + n.height)) + 24 - y,
  };
  // JSON Canvas array order is also the stacking order.
  const nodes = c.nodes.slice();
  nodes.splice(nodes.indexOf(cards[0]), 0, group);
  return { ...c, nodes };
}

// Keep legacy section data intact when removing the last imported group.
export function ungroupSelection(c: CanvasData, ids: string[]): CanvasData {
  const selection = new Set(ids);
  const removed = new Set(c.nodes.filter(n => n.type === 'group' && selection.has(n.id)).map(n => n.id));
  if (!removed.size) return c;
  const nodes = c.nodes.filter(n => !removed.has(n.id));
  const edges = c.edges.filter(e => !removed.has(e.fromNode) && !removed.has(e.toNode));
  const pin = c.metadata?.sections?.length && !nodes.some(n => n.type === 'group');
  return { ...c, nodes, edges, ...(pin ? { skenaFreeCanvas: true } : {}) };
}

export function duplicateSelection(c: CanvasData, ids: string[], newId: () => string, dx: number, dy: number) {
  const copies = new Map(expandSelection(c, ids).map(id => [id, newId()]));
  if (!copies.size) return { canvas: c, ids: [] };
  const nodes = c.nodes.filter(n => copies.has(n.id)).map(n => {
    const copy = { ...n, id: copies.get(n.id)!, x: n.x + dx, y: n.y + dy };
    delete copy.nodeLabel;
    return copy;
  });
  const edges = c.edges.flatMap(e => {
    const fromNode = copies.get(e.fromNode), toNode = copies.get(e.toNode);
    return fromNode && toNode ? [{ ...e, id: newId(), fromNode, toNode }] : [];
  });
  return {
    canvas: { ...c, nodes: [...c.nodes, ...nodes], edges: [...c.edges, ...edges] },
    ids: [...copies.values()],
  };
}

type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'horizontal' | 'vertical' | 'row' | 'column' | 'grid' | 'width' | 'height';

export function alignSelection(c: CanvasData, ids: string[], mode: Alignment): CanvasData {
  const selection = new Set(ids);
  const selected = c.nodes.filter(n => selection.has(n.id));
  const groups = selected.filter(n => n.type === 'group');
  // Treat a selected group as one object. Coincident groups use the first in stacking order.
  const cards = selected.filter(n => !groups.some(g => g !== n && contains(g, n) &&
    (n.type !== 'group' || !contains(n, g) || groups.indexOf(g) < groups.indexOf(n))));
  const distribute = mode === 'horizontal' || mode === 'vertical';
  if (cards.length < (distribute ? 3 : 2)) return c;
  if (mode === 'width' || mode === 'height') {
    // Use the largest dimension so matching a group never cuts off its children.
    const extent = Math.max(...cards.map(n => n[mode]));
    const top = new Set(cards);
    return { ...c, nodes: c.nodes.map(n => top.has(n) ? { ...n, [mode]: extent } : n) };
  }
  if (mode === 'row' || mode === 'column' || mode === 'grid') {
    const columns = mode === 'column' ? 1 : mode === 'row' ? cards.length : Math.ceil(Math.sqrt(cards.length));
    const left = Math.min(...cards.map(n => n.x));
    const top = Math.min(...cards.map(n => n.y));
    cards.sort((a, b) => mode === 'row' ? a.x - b.x || a.y - b.y : a.y - b.y || a.x - b.x);
    const widths = Array<number>(columns).fill(0);
    cards.forEach((n, i) => { widths[i % columns] = Math.max(widths[i % columns], n.width); });
    const positions = new Map<string, { x: number; y: number }>();
    let x = left, y = top, height = 0;
    cards.forEach((n, i) => {
      if (i && i % columns === 0) {
        x = left;
        y += height + 48;
        height = 0;
      }
      positions.set(n.id, { x, y });
      x += widths[i % columns] + 48;
      height = Math.max(height, n.height);
    });
    return { ...c, nodes: moveCards(c.nodes, positions) };
  }
  const axis = ['left', 'right', 'center', 'horizontal'].includes(mode) ? 'x' : 'y';
  const size = axis === 'x' ? 'width' : 'height';
  cards.sort((a, b) => a[axis] - b[axis]);
  const start = cards[0][axis];
  const end = Math.max(...cards.map(n => n[axis] + n[size]));
  const gap = (end - start - cards.reduce((total, n) => total + n[size], 0)) / (cards.length - 1);
  let cursor = start;
  const moves = new Map<string, { x: number; y: number }>();
  for (const n of cards) {
    const p = { x: n.x, y: n.y };
    if (distribute) {
      p[axis] = cursor;
      cursor += n[size] + gap;
    } else if (mode === 'center' || mode === 'middle') p[axis] = (start + end - n[size]) / 2;
    else if (mode === 'right' || mode === 'bottom') p[axis] = end - n[size];
    else p[axis] = start;
    moves.set(n.id, p);
  }
  return { ...c, nodes: moveCards(c.nodes, moves) };
}

// Resolve a common Obsidian #Heading or #^block-id without modifying the note.
// Unknown references degrade to the whole file so their contents stay available.
export function noteExcerpt(text: string, ref?: string): string {
  if (!ref?.startsWith('#') || ref.length < 2) return text;
  const lines = text.split(/\r?\n/);
  let fence = '';
  let start = -1;
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const marker = line.trimStart().match(/^(\x60{3,}|~{3,})/)?.[0];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = '';
      continue;
    }
    if (marker) { fence = marker; continue; }
    if (ref.startsWith('#^')) {
      const id = ref.slice(1);
      if (line !== id && !line.endsWith(' ' + id)) continue;
      let first = i;
      while (first && !lines[first - 1].trim()) first--;
      while (first && lines[first - 1].trim() && !/^#{1,6}\s/.test(lines[first - 1])) first--;
      return [...lines.slice(first, i), line.slice(0, -id.length)].join('\n').trim();
    }
    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+)/);
    if (!heading) continue;
    if (start >= 0) {
      if (heading[1].length <= depth) return lines.slice(start, i).join('\n').trimEnd();
    } else if (heading[2].replace(/\s+#+$/, '').trim() === ref.slice(1)) {
      start = i;
      depth = heading[1].length;
    }
  }
  return start >= 0 ? lines.slice(start).join('\n') : text;
}
