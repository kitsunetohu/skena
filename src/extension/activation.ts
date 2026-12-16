import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { parseBoard } from '../shared/restrictedBoard';

let initial: vscode.Tab | undefined;
let full: typeof import('./extension') | undefined;

export function activate(context: vscode.ExtensionContext) {
  if (vscode.workspace.isTrusted) {
    // Kept in a separate bundle. No trusted imports or startup effects in restricted mode.
    full = require('./extension.js') as typeof import('./extension');
    return full.activate(context);
  }
  context.subscriptions.push(vscode.window.registerCustomEditorProvider('skena.canvasEditor', {
    resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel) {
      setupEditor(context, document, panel);
    },
  } as vscode.CustomTextEditorProvider, {
    webviewOptions: { retainContextWhenHidden: true },
    supportsMultipleEditorsPerDocument: false,
  }));

  // On a fresh install the first file may open as text before VS Code indexes
  // custom editors. Only handle that initial, clean tab, never subsequent reopens.
  const doc = vscode.window.activeTextEditor?.document;
  if (doc?.uri.scheme === 'file' && doc.languageId === 'jsoncanvas' && !doc.isDirty &&
      /\.canvas$/i.test(doc.uri.path) && !doc.isClosed) {
    const associations = vscode.workspace.getConfiguration('workbench', doc.uri)
      .get<Record<string, string>>('editorAssociations', {});
    if (!Object.keys(associations).some(pattern => vscode.languages.match({ pattern }, doc) > 0)) {
      void reopenInitialTab(doc);
    }
  }
}

async function reopenInitialTab(doc: vscode.TextDocument) {
  const group = vscode.window.tabGroups.activeTabGroup;
  const original = group.activeTab;
  if (!(original?.input instanceof vscode.TabInputText) || original.input.uri.toString() !== doc.uri.toString()) return;
  if (original.isPinned) return;
  initial = original;
  try {
    await vscode.commands.executeCommand('vscode.openWith', doc.uri, 'skena.canvasEditor');
  } catch {
    initial = undefined; // Leave the original text editor available.
  }
}

// Wait until the replacement webview has loaded and VS Code has updated its tab list.
function finishReopen(doc: vscode.TextDocument, panel: vscode.WebviewPanel) {
  const original = initial;
  if (!original || !(original.input instanceof vscode.TabInputText) ||
      original.input.uri.toString() !== doc.uri.toString()) return;
  initial = undefined;
  const group = vscode.window.tabGroups.activeTabGroup;
  const source = group.tabs.find(tab => tab.input instanceof vscode.TabInputText &&
    tab.input.uri.toString() === doc.uri.toString());
  if (source && group.viewColumn === original.group.viewColumn && panel.viewColumn === group.viewColumn &&
      group.activeTab !== source && !source.isDirty && !source.isPinned && !doc.isDirty) {
    void vscode.window.tabGroups.close(source, true);
  }
}

export function deactivate() { full?.deactivate(); }

function setupEditor(context: vscode.ExtensionContext, doc: vscode.TextDocument, panel: vscode.WebviewPanel) {
  const view = panel.webview;
  const assets = vscode.Uri.joinPath(context.extensionUri, 'dist', 'restricted');
  view.options = { enableScripts: true, enableCommandUris: false, enableForms: false, localResourceRoots: [assets] };
  const nonce = randomBytes(18).toString('hex');
  const asset = (file: string) => view.asWebviewUri(vscode.Uri.joinPath(assets, file));
  const publish = () => view.postMessage({ type: 'load', text: doc.getText(), version: doc.version });
  let writing = false;
  const changed = vscode.workspace.onDidChangeTextDocument(e => {
    if (e.document === doc && e.contentChanges.length && !writing) void publish();
  });

  // Only the VS Code document passed to this editor is editable. Never accept a URI,
  // command, external file reference or clipboard operation from the webview.
  const saved = vscode.workspace.onDidSaveTextDocument(document => {
    if (document === doc) void view.postMessage({ type: 'persisted' });
  });
  const messages = view.onDidReceiveMessage(async msg => {
    if (msg?.type === 'ready') { void publish(); finishReopen(doc, panel); return; }
    if (msg?.type !== 'saveCanvas' || !Number.isSafeInteger(msg.seq) || writing || doc.isClosed) return;
    writing = true;
    try {
      if (msg.baseVersion !== doc.version) { void publish(); return; }
      parseBoard(doc.getText());
      const eol = doc.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
      const text = JSON.stringify(msg.canvas, null, 2).replace(/\n/g, eol) + eol;
      parseBoard(text);
      const edit = new vscode.WorkspaceEdit();
      edit.replace(doc.uri, new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), text);
      if (!await vscode.workspace.applyEdit(edit) || doc.getText() !== text) throw Error('edit rejected');
      void view.postMessage({ type: 'saved', seq: msg.seq, dirty: doc.isDirty, version: doc.version });
    } catch {
      void view.postMessage({ type: 'failed', seq: msg.seq });
    } finally {
      writing = false;
    }
  });
  panel.onDidDispose(() => { messages.dispose(); changed.dispose(); saved.dispose(); });
  view.html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${view.cspSource} 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'">
    <link rel="stylesheet" href="${asset('canvas.css')}">
    </head><body><div id="root"></div><script nonce="${nonce}" src="${asset('canvas.js')}"></script></body></html>`;
}
