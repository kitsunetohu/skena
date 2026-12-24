import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { imagePath } from '../src/shared/canvasImage';

const parser = unified().use(remarkParse).use(remarkGfm);

// Walk Markdown, including reference images. Code blocks and unused definitions
// must never cause a filesystem read.
export function imageRefs(board) {
  const refs = new Set();
  function add(src) {
    const key = imagePath(src);
    if (key && refs.size < 128) refs.add(key);
  }
  for (const node of board.nodes) {
    if (refs.size >= 128) break;
    if (node.type === 'file') add(node.file);
    if (node.type === 'group') add(node.background);
    if (node.type !== 'text' || !node.text.includes('![')) continue;
    const definitions = new Map(), used = [];
    function visit(n) {
      if (n.type === 'image') add(n.url);
      if (n.type === 'definition' && !definitions.has(n.identifier)) definitions.set(n.identifier, n.url);
      if (n.type === 'imageReference') used.push(n.identifier);
      n.children?.forEach(visit);
    }
    visit(parser.parse(node.text));
    for (const id of used) add(definitions.get(id));
  }
  return [...refs];
}
