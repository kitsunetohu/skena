import { isFreeCanvas } from '../src/shared/freeCanvas';
export const limit = 512 * 1024;
export function decode(raw) {
  if (new TextEncoder().encode(raw).length > limit) throw Error('此版本支持不超过 512 KiB 的画布。');
  const input = raw.trim() ? JSON.parse(raw.trim()) : { nodes: [] };
  if (!input || !(Array.isArray(input.nodes) || Array.isArray(input.edges) || Object.keys(input).length === 0)
    || Array.isArray(input) || typeof input !== 'object' || 'nodes' in input && !Array.isArray(input.nodes)
    || 'edges' in input && !Array.isArray(input.edges)) throw Error('画布格式错误。');
  const board = { ...input, nodes: input.nodes ?? [], edges: input.edges ?? [] };
  const ids = new Set();
  function unique(item) {
    if (!item || !item.id || typeof item.id !== 'string' || ids.has(item.id)) throw Error('画布存在缺失或重复 ID。');
    ids.add(item.id);
  }
  for (const n of board.nodes) {
    unique(n);
    if (![n.x,n.y,n.width,n.height].every(Number.isFinite) || n.width <= 0 || n.height <= 0 ||
      (n.type !== 'group' && typeof n[n.type === 'link' ? 'url' : n.type] !== 'string')) throw Error('卡片数据无效。');
  }
  if (!isFreeCanvas(board)) throw Error('请用 VS Code 打开研究视图画布。');
  const nodes = new Set(ids);
  for (const edge of board.edges) {
    unique(edge);
    if (!nodes.has(edge.toNode) || !nodes.has(edge.fromNode)) throw Error('存在无效连线，请先修复。');
  }
  return board;
}
