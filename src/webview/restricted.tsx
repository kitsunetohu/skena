import React from 'react';
import { createRoot } from 'react-dom/client';
import { FreeCanvas } from './canvas/FreeCanvas';
import { parseBoard } from '../shared/restrictedBoard';
import '@xyflow/react/dist/style.css';
import '@vscode/codicons/dist/codicon.css';
import './styles/free-canvas.css';

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
const host = acquireVsCodeApi();
const root = createRoot(document.getElementById('root')!);
let clipboard = '';
function emit(name: string, detail: unknown) {
  window.dispatchEvent(new CustomEvent('skena:' + name, { detail }));
}
function send(value: unknown) {
  const msg = value as { type: string; text?: string };
  switch (msg.type) {
    case 'saveCanvas': host.postMessage(msg); break;
    case 'writeClipboard': clipboard = msg.text ?? ''; break;
    case 'requestClipboardRead': if (clipboard) emit('clipboardContent', clipboard); break;
  }
}
document.addEventListener('click', event => {
  if ((event.target as Element).closest('a')) event.preventDefault();
}, true);
window.addEventListener('message', ({ data }) => {
  if (data?.type === 'persisted') emit('persisted', data);
  if (data?.type === 'saved') emit('canvasSaved', data);
  if (data?.type === 'failed') emit('canvasSaveFailed', data.seq);
  if (data?.type !== 'load') return;
  try {
    const canvas = parseBoard(data.text);
    root.render(<FreeCanvas documentMode canvas={canvas} version={data.version} localFiles={false} send={send} onFocus={() => {}} />);
  } catch {
    root.render(<p>无法在受限模式下显示此文件。请用「重新打开编辑器方式 → 文本编辑器」检查 JSON Canvas 格式。原文件未修改。</p>);
  }
});
host.postMessage({ type: 'ready' });
