import type { CanvasData, CanvasNode } from './types';

// Section-based Skena documents retain their layout engine. A group on an
// imported board can also carry sections seeded by older versions on open.
export function isFreeCanvas(c: CanvasData): boolean {
  return (!c.metadata?.sections?.length || c.nodes.some(n => n.type === 'group'))
    && c.nodes.every(n => ['group', 'text', 'file', 'link'].includes(n.type));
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
      const g = groups.find(g => n.x >= g.x && n.y >= g.y &&
        n.x + n.width <= g.x + g.width && n.y + n.height <= g.y + g.height);
      if (!g) return n;
      const target = positions.get(g.id)!;
      p = { x: n.x + target.x - g.x, y: n.y + target.y - g.y };
    }
    return { ...n, x: Math.round(p.x), y: Math.round(p.y) };
  });
}
