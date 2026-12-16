// node esbuild.config.mjs --production && node --test tests/restricted.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { randomBytes } from 'node:crypto';

const entry = readFileSync('dist/activation.js', 'utf8');
function load(api) {
  const mod = {};
  runInNewContext(entry, { module: mod, require(id) {
    if (id === 'vscode') return api;
    if (id === 'node:crypto') return { randomBytes };
    if (api.workspace.isTrusted && id === './extension.js') return { activate: () => 'trusted' };
    throw Error('unexpected module: ' + id);
  } });
  return mod.exports;
}

test('full runtime is only imported in a trusted workspace', () => {
  assert.equal(load({ workspace: { isTrusted: true } }).activate({}), 'trusted');
});

test('restricted editor only edits its own current VS Code document', async () => {
  const uri = 'file:///test.canvas';
  let provider, receive, onChange, edits = 0;
  const messages = [];
  const disposable = { dispose() {} };
  const doc = { uri, version: 1, text: readFileSync('tests/fixtures/obsidian-canvas/02-media.canvas','utf8'),
    getText() { return this.text; }, positionAt(offset) { return offset; } };
  const workspace = {
    isTrusted: false,
    onDidSaveTextDocument() { return disposable; },
    onDidChangeTextDocument(fn) { onChange = fn; return disposable; },
    async applyEdit(edit) {
      assert.equal(edit.uri, uri);
      edits++;
      doc.text = edit.text;
      doc.version++;
      onChange({ document: doc, contentChanges: [{}] });
      return true;
    },
  };
  const api = { workspace, EndOfLine: { CRLF: 2 }, Uri: { joinPath: (...segments) => segments.join('/') },
    Range: class {}, WorkspaceEdit: class { replace(uri, range, text) { Object.assign(this, { uri, text }); } },
    window: { registerCustomEditorProvider(id, editor) { provider = editor; return disposable; } } };
  const view = { asWebviewUri: path => path, cspSource: 'vscode-resource:',
    onDidReceiveMessage(fn) { receive = fn; return disposable; }, postMessage(m) { messages.push(m); } };
  load(api).activate({ extensionUri: '/extension', subscriptions: [] });
  provider.resolveCustomTextEditor(doc, { webview: view, onDidDispose() {} });
  assert.deepEqual([...view.options.localResourceRoots], ['/extension/dist/restricted']);
  assert.equal(view.options.enableCommandUris, false);
  assert.match(view.html, /default-src 'none'/);
  assert.ok(!view.html.includes('note.md'));
  await receive({ type: 'ready' });
  assert.equal(messages.pop().text, doc.text);
  for (const type of ['openFile', 'freePickFiles', 'freeDropFiles', 'writeClipboard', 'execute', 'runCode']) {
    await receive({ type, uri: 'file:///other.md' });
  }
  assert.equal(messages.length, 0);
  const data = JSON.parse(doc.text);
  const edit = { type: 'saveCanvas', seq: 3, baseVersion: 1, canvas: data, uri: 'file:///other.canvas' };
  await receive({ ...edit, canvas: { nodes: [{ id: 'code', type: 'code' }] } });
  assert.equal(messages.pop().type, 'failed');
  assert.equal(edits, 0);
  data.nodes[0].x -= 12;
  await receive(edit);
  assert.equal(messages.pop().type, 'saved');
  assert.deepEqual(JSON.parse(doc.text), data);
  await receive(edit);
  assert.equal(messages.pop().type, 'load');
  assert.equal(edits, 1);
});
