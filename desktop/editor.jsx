import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpenAIExtensions } from '@openai/mcp-extensions/app';
import { setImages } from './preview.jsx';
import { imagePicker } from './picker.mjs';
import { decode } from './board.mjs';
import { App } from '@modelcontextprotocol/ext-apps';
import { FreeCanvas } from '../src/webview/canvas/FreeCanvas';
import '@xyflow/react/dist/style.css';
import { ThemeControl, hostTheme, receiveTheme, themeGeneration } from './theme.jsx';
import { connectSidebar } from './sidebar.mjs';
import '../src/webview/styles/free-canvas.css';
import './editor.css';

const app = new App({ name: 'Skena Canvas', version: SKENA_VERSION }, {}, { autoResize: false });
const extensions = new OpenAIExtensions(app);
let hostUri, readOnly = false;
let sideRpc, taskReadOnly = false;
const local = document.body.hasAttribute('data-local');
const root = createRoot(document.querySelector('main'));
const status = document.querySelector('output');
const reload = document.querySelector('#reload');
const expand = document.querySelector('#expand');
let mount = 0;
let session, revision = '', generation = 0, epoch = 0;
let saving = false, reading = false, dirty = false, pressed = false;
let clipboard = '';
function show(message) { status.textContent = message; }
const pickImages = imagePicker(setImages, show);
function updateImages(result, board) {
  if (hostUri) {
    try { pickImages(board); } catch { setImages({}); }
  }
  else if (result._meta?.images) setImages(result._meta.images);
}
function emit(type, detail) { window.dispatchEvent(new CustomEvent('skena:' + type, { detail })); }
async function fileRpc(name, args) {
  const resources = extensions.resources;
  if (!resources) throw Error('此版本不支持文件面板。请在对话中用 open_canvas 打开。');
  if (name === 'save_canvas') {
    if (readOnly || !revision) throw Error('当前文件只读。');
    const text = JSON.stringify(decode(args.json), null, 2);
    decode(text);
    const saved = await resources.write(hostUri, { text, ifMatch: revision });
    if (saved.outcome === 'conflict') throw Error('磁盘文件已更新，未覆盖。请检查改动后重新加载。');
    if (saved.outcome !== 'saved') throw Error('文件过大，未保存。');
    return { structuredContent: { revision: saved.etag } };
  }
  const result = await resources.read({ uri: hostUri, representation: 'text' });
  const item = result.contents.find(c => c.uri === hostUri);
  if (typeof item?.text !== 'string') throw Error('宿主未返回画布文本。');
  const { writable, etag } = item.openaiMetadata ?? {};
  const locked = !writable || !etag;
  if (etag && etag === args.revision && locked === readOnly) return { structuredContent: { revision: etag } };
  return { structuredContent: { revision: etag ?? '' }, _meta: { board: decode(item.text), readOnly: locked } };
}
async function rpc(name, args) {
  if (hostUri) return fileRpc(name, { revision, ...args });
  const before = themeGeneration();
  const r = sideRpc ? await sideRpc(name, { revision, ...args }) : local ? await fetch('/canvas', {
    method: 'POST', headers: { Authorization: 'Bearer ' + session },
    body: JSON.stringify({ name, revision, ...args }),
  }).then(response => {
    if (!response.ok) throw Error('链接无效，请重新打开画布。');
    return response.json();
  }) : await app.callServerTool({ name, arguments: name === 'set_canvas_theme' ? args : { session, revision, ...args } });
  if (r.isError) throw Error(r.content?.[0]?.text || '操作失败，请重试。');
  if (name === 'set_canvas_theme') return r.structuredContent?.canvasTheme;
  if (name === 'refresh_canvas' && before === themeGeneration()) receiveTheme(r.structuredContent?.canvasTheme);
  if (!r.structuredContent?.revision) throw Error('宿主未返回文件版本。');
  return r;
}

async function send(message) {
  if (message.type === 'writeClipboard') {
    clipboard = message.text;
    try { await navigator.clipboard.writeText(clipboard); } catch { show('已复制到画布内部剪贴板'); }
  } else if (message.type === 'requestClipboardRead') {
    let text = clipboard;
    try { text = await navigator.clipboard.readText(); } catch { /* isolated iframe */ }
    if (text) emit('clipboardContent', text);
  } else if (message.type === 'saveCanvas') {
    epoch++;
    saving = dirty = true;
    show('保存中…');
    try {
      const r = await rpc('save_canvas', { json: JSON.stringify(message.canvas) });
      revision = r.structuredContent.revision;
      updateImages(r, message.canvas);
      saving = dirty = false;
      reload.hidden = true;
      armed = false;
      reload.textContent = '重新加载';
      show('已保存');
      emit('canvasSaved', { seq: message.seq, version: ++generation });
    } catch (e) {
      saving = false;
      // A stale write is never retried blind. Rebase on a fresh snapshot in FreeCanvas.
      const attempt = epoch;
      try {
        const fresh = await rpc('refresh_canvas', {});
        if (epoch !== attempt) return;
        if (fresh._meta?.board && !fresh._meta.readOnly && fresh.structuredContent.revision !== revision) {
          display(fresh);
          return;
        }
      } catch { /* retain the original save error and draft */ }
      show(e.message);
      reload.hidden = false;
      emit('canvasSaveFailed', message.seq);
    }
  } else if (message.type === 'openFile' || message.type === 'freeDropFiles') {
    show('请在 VS Code 中打开引用文件');
  }
}

function syncStatus(text) {
  if (text === '存在冲突') {
    dirty = true;
    reload.hidden = false;
    show('存在冲突 · 请先复制草稿');
  } else if (text === '其他应用已更新') {
    dirty = false;
    if (!readOnly) show(text);
  }
}
function display(r) {
  updateImages(r, r._meta.board);
  revision = r.structuredContent.revision;
  readOnly = taskReadOnly || !!r._meta.readOnly;
  root.render(<FreeCanvas themeControl={<ThemeControl save={theme => rpc('set_canvas_theme', { theme })} />} key={mount} readOnly={readOnly} canvas={r._meta.board} version={++generation}
    localFiles={false} send={send} onSync={syncStatus} onFocus={() => {}} />);
}
function busy() {
  return dirty || saving || pressed || document.hidden ||
    document.activeElement?.matches('input, textarea, [contenteditable=true]') || document.querySelector('.free-note');
}
async function refresh(discard = false) {
  if ((!session && !hostUri) || reading || saving || (!discard && busy())) return;
  reading = true;
  const start = epoch;
  try {
    const r = await rpc('refresh_canvas', discard ? { revision: '' } : {});
    if (epoch !== start || (!discard && busy())) return;
    if (r._meta?.board) {
      if (discard) { mount++; dirty = false; armed = false; }
      display(r);
      show(readOnly ? '宿主只读 · 可用 open_canvas 编辑本地原件' : '已保存');
    } else if (!revision) throw Error('未收到画布数据，请在本地对话重新打开。');
    reload.hidden = true;
    reload.textContent = '重新加载';
  } catch (e) {
    show(e.message);
    reload.hidden = false;
  } finally {
    reading = false;
  }
}
let armed = false;
reload.onclick = () => {
  if (dirty && !armed) {
    armed = true;
    reload.textContent = '放弃本地更改并重载';
    setTimeout(() => { armed = false; reload.textContent = '重新加载'; }, 5000);
    return;
  }
  void refresh(true);
};
window.addEventListener('pointerdown', () => { pressed = true; });
for (const event of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(event, () => { pressed = false; });
document.addEventListener('click', e => {
  if (e.target.closest('a')) { e.preventDefault(); show('请在 VS Code 中打开外部链接'); }
});
function context(ctx) {
  if (ctx.theme) hostTheme(ctx.theme);
  if (ctx.availableDisplayModes) expand.hidden = !ctx.availableDisplayModes.includes('fullscreen');
  if (ctx.displayMode) {
    document.body.classList.toggle('full', ctx.displayMode === 'fullscreen');
    expand.textContent = ctx.displayMode === 'fullscreen' ? '退出全屏' : '全屏';
  }
}
expand.onclick = async () => {
  try { context({ displayMode: (await app.requestDisplayMode({
    mode: document.body.classList.contains('full') ? 'inline' : 'fullscreen',
  })).mode }); } catch { show('此宿主不支持全屏'); }
};
app.onhostcontextchanged = context;
async function openFile(file) {
  if (hostUri || session || !file?.resourceUri || !/\.canvas$/i.test(file.name)) return;
  hostUri = file.resourceUri;
  document.body.classList.add('side');
  document.querySelector('strong').textContent = file.name;
  const resources = extensions.resources;
  if (resources) {
    resources.addUpdateHandler(({ params }) => {
      if (params.uri === hostUri) void refresh();
    });
    try { await resources.subscribe({ uri: hostUri }); } catch { /* fallback polling below */ }
  }
  await refresh();
  setInterval(() => refresh(), 5000);
}
app.ontoolinput = input => { void openFile(input.arguments?.file); };
app.ontoolresult = result => {
  if (result.structuredContent?.file) return void openFile(result.structuredContent.file);
  if (result.isError) return show(result.content?.[0]?.text || '打开失败');
  if (!result._meta?.session || session || hostUri) return;
  taskReadOnly = !!result._meta.readOnly;
  session = result._meta.session;
  document.querySelector('strong').textContent = result.structuredContent.name;
  void refresh();
  setInterval(() => refresh(), 3500);
};
if (document.body.hasAttribute('data-sidebar')) {
  sideRpc = connectSidebar({ hostTheme, receiveTheme, getSession: () => session, refresh, show, async bind(m) {
    if (session && (dirty || saving || pressed ||
        document.activeElement?.matches('textarea,input,[contenteditable=true]') || document.querySelector('.free-note'))) {
      show('请先保存当前改动，再打开另一张画布');
      return 'busy';
    }
    if (reading) return 'reading';
    setImages({});
    session = m.token;
    revision = '';
    mount++;
    epoch++;
    root.render(null);
    document.querySelector('strong').textContent = m.name;
    show('正在打开…');
    await refresh(true);
  } });
} else if (local) {
  session = location.hash.slice(1);
  document.body.classList.add('side');
  document.title = 'Skena Canvas';
  if (session) {
    void refresh();
    setInterval(() => refresh(), 3500);
  } else show('需要带有会话标识的本地链接');
} else app.connect().then(() => {
  context(app.getHostContext() || {});
  if (!hostUri) void app.sendSizeChanged({ height: 570 });
}).catch(e => show('无法连接本地宿主 · ' + e.message));
