import { createHash, randomUUID } from 'node:crypto';
import { readFile, realpath, stat, lstat } from 'node:fs/promises';
import path from 'node:path';
import { writeCanvasJson } from '../src/extension/canvas-io';
import { withCanvasLock } from '../src/extension/canvasLock';
import { decode, limit } from './board.mjs';
import { pendingNotes, updateNote } from '../src/shared/annotations';

import { readCanvasImage } from '../src/extension/canvasImage';
import { totalLimit } from '../src/shared/canvasImage';
import { imageRefs } from './images.mjs';
import { tools } from './tools.mjs';
export { uri, tools } from './tools.mjs';
const sessions = new Map();
const hash = text => createHash('sha256').update(text).digest('hex');
async function localFile(p) {
  if (typeof p !== 'string' || !path.isAbsolute(p) || !/\.canvas$/i.test(p)
    || /^[\\/]{2}/.test(p) || (process.platform === 'win32' && p.slice(2).includes(':')))
    throw Error('请指定本地 .canvas 文件的绝对路径。');
  const actual = await realpath(p);
  if (!(await lstat(p)).isFile() || !/\.canvas$/i.test(actual) || /^[\\/]{2}/.test(actual))
    throw Error('请选择普通本地画布文件。');
  return actual;
}

function result(text, data, meta) {
  return { content: [{ type: 'text', text }], structuredContent: data, _meta: meta };
}

async function execute(name, args) {
  const session = sessions.get(args.session);
  const editor = name === 'save_canvas' || name === 'refresh_canvas';
  if (editor && !session) throw Error('会话已结束，请重新打开画布。');
  const file = await localFile(editor ? session : args.path);
  if (editor && file !== session) throw Error('文件路径已改变，请重新打开。');
  let preview, previous;
  const response = await withCanvasLock(file, 'desktop', async held => {
    if ((await stat(file)).size > limit) throw Error('画布超过 512 KiB。');
    const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(file));
    const revision = hash(raw);
    if (name === 'refresh_canvas' && revision === args.revision) return result('无变化', { revision });
    const board = decode(raw);
    if (name === 'refresh_canvas') {
      preview = board;
      return result('已刷新', { revision }, { board });
    }
    if (name === 'save_canvas' || name === 'reply_canvas') {
      if (revision !== args.revision) throw Error('磁盘文件已更新，未覆盖。请检查改动后重新加载。');
      const next = name === 'save_canvas' ? decode(args.json) :
        updateNote(board, args.id, args.resolve, args.reply);
      const json = JSON.stringify(next, null, 2);
      decode(json);
      await writeCanvasJson(file, json, async () => {
        await held();
        if (hash(await readFile(file)) !== revision) throw Error('文件已变化，未覆盖。');
      });
      if (name === 'save_canvas') { preview = next; previous = board; }
      return result('已保存', { revision: hash(json) });
    }
    const notes = pendingNotes(board);
    const summary = { name: path.basename(file), revision, nodes: board.nodes.length, edges: board.edges.length,
      pending: notes.map(n => ({ ...n, body: n.body.slice(0, 400) })) };
    const title = summary.name + ' · ' + summary.nodes + ' 张卡片 · ' + notes.length + ' 条待处理 @agent 批注';
    if (name === 'review_canvas') return result(title + '\n' + JSON.stringify({ ...board, revision }), summary);
    const token = randomUUID();
    if (sessions.size >= 128) sessions.delete(sessions.keys().next().value);
    sessions.set(token, file);
    return result(title + '\n' + JSON.stringify(summary.pending), summary, { session: token });
  });
  // No caller-supplied file argument. Derive the allowlist from the committed
  // snapshot, outside the write lock. Only private UI responses carry pixels.
  if (preview) {
    try {
      const refs = imageRefs(preview);
      if (previous && JSON.stringify(imageRefs(previous)) === JSON.stringify(refs)) return response;
      const images = {};
      let remaining = totalLimit;
      for (const ref of refs) {
        const image = await readCanvasImage(path.dirname(file), ref, remaining).catch(() => undefined);
        if (!image) continue;
        images[ref] = image.uri;
        remaining -= image.size;
        if (!remaining) break;
      }
      response._meta = { ...response._meta, images };
    } catch { /* A preview failure cannot turn a committed save into a failed one. */ }
  }
  return response;
}

export async function call(name, args) {
  try {
    const schema = tools.find(t => t.name === name)?.inputSchema;
    if (!schema || !args || schema.required.some(k => typeof args[k] !== schema.properties[k].type ||
      (schema.properties[k].minLength && !args[k].trim()))) throw Error('工具参数无效。');
    return await execute(name, args);
  } catch (e) {
    return { isError: true, content: [{ type: 'text', text: e.message || '无法打开画布。' }] };
  }
}
