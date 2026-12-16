import type { CanvasData, CanvasNode } from './types';

// The first line is deliberately plain Markdown. No vendor-specific JSON fields.
const pending = '## 💬 @agent [ ]';
const done = '## 💬 @agent [x]';

export function annotation(n?: CanvasNode) {
  if (n?.type !== 'text') return;
  const first = n.text.split('\n', 1)[0].trim();
  if (first !== pending && first !== done) return;
  return { id: n.id, resolved: first === done, body: n.text.slice(first.length).trim() };
}

export function pendingNotes(board: CanvasData) {
  return board.nodes.flatMap(n => {
    const note = annotation(n);
    if (!note || note.resolved) return [];
    return [{ ...note, targets: board.edges.filter(e => e.toNode === n.id).map(e => e.fromNode) }];
  });
}

export function annotate(board: CanvasData, target: CanvasNode, body: string, id: string, edgeId: string): CanvasData {
  const x = target.x + target.width + 64;
  let y = target.y;
  const width = 290, height = 166;
  const column = board.nodes.filter(n => n.type !== 'group' && n.x < x + width && n.x + n.width > x);
  for (const n of column.sort((a, b) => a.y - b.y)) {
    if (n.y < y + height && n.y + n.height > y) y = n.y + n.height + 24;
  }
  return { ...board, nodes: [...board.nodes,
    { id, type: 'text', x, y, width, height, text: pending + '\n\n' + body.trim(), color: '3' }],
    edges: [...board.edges, { id: edgeId, fromNode: target.id, fromSide: 'right',
      toNode: id, toSide: 'left', label: '批注' }] };
}

export function updateNote(board: CanvasData, id: string, resolved: boolean, reply = ''): CanvasData {
  const note = annotation(board.nodes.find(n => n.id === id));
  if (!note) throw new Error('找不到这条批注，请刷新画布。');
  const text = [resolved ? done : pending, note.body, reply.trim() && '**Agent 回复**\n' + reply.trim()]
    .filter(Boolean).join('\n\n');
  return { ...board, nodes: board.nodes.map(n => n.id === id && n.type === 'text'
    ? { ...n, text, color: resolved ? '4' : '3' } : n) };
}
