import type { CanvasData } from './types';

// Compare JSON values independent of object key order, including extension fields.
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length &&
    Object.keys(x).every(k => Object.prototype.hasOwnProperty.call(y, k) && same(x[k], y[k]));
}

function choose<T>(base: T, local: T, remote: T): T {
  if (same(local, base) || same(local, remote)) return remote;
  if (same(remote, base)) return local;
  throw Error('conflict');
}

function items<T extends { id: string }>(before: T[], mine: T[], theirs: T[]): T[] {
  const index = (list: T[]) => new Map(list.map(item => [item.id, item]));
  const b = index(before), l = index(mine), r = index(theirs);
  if (b.size !== before.length || l.size !== mine.length || r.size !== theirs.length) throw Error('duplicate');
  // Preserve stacking order, including a one-sided change of layer.
  const common = (list: T[]) => list.map(x => x.id).filter(id => b.has(id) && l.has(id) && r.has(id));
  const order = choose(common(before), common(mine), common(theirs));
  const ids = new Set(same(order, common(theirs)) ? [...r.keys(), ...l.keys()] : [...l.keys(), ...r.keys()]);
  const result: T[] = [];
  for (const id of ids) {
    const item = choose(b.get(id), l.get(id), r.get(id));
    if (item) result.push(item);
  }
  return result;
}

// null means keep the draft and stop writing. Never silently drop dangling wires.
export function mergeFree(base: CanvasData, local: CanvasData, remote: CanvasData): CanvasData | null {
  try {
    const { nodes: bn, edges: be, ...b } = base;
    const { nodes: ln, edges: le, ...l } = local;
    const { nodes: rn, edges: re, ...r } = remote;
    const nodes = items(bn, ln, rn), edges = items(be, le, re);
    const ids = new Set(nodes.map(n => n.id));
    if (edges.some(e => ids.has(e.id) || !ids.has(e.fromNode) || !ids.has(e.toNode))) return null;
    const merged = { ...choose(b, l, r), nodes, edges };
    return same(merged, remote) ? remote : merged;
  } catch {
    return null;
  }
}
