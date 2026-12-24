// Run after npm --prefix desktop run build. Real stdio, files and Chromium, simulated iframe parent.
import { checkImages, checkImageBoundary } from './desktop-images.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import vm from 'node:vm';
import { once } from 'node:events';

const dep = createRequire(new URL('../desktop/package.json', import.meta.url));
const { Client } = dep('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = dep('@modelcontextprotocol/sdk/client/stdio.js');
const { chromium } = dep('playwright-core');
const { unzipSync } = dep('fflate');
const root = resolve('dist/desktop');
const tmp = mkdtempSync(join(root, 'smoke-'));
const file = join(tmp, '协作 画布.canvas');
const board = () => JSON.parse(readFileSync(file, 'utf8'));
const vscode = new Client({ name: 'skena-vscode-test', version: '1' });
const client = new Client({ name: 'skena-tests', version: '1' });
const archive = unzipSync(readFileSync(join(root, 'skena-canvas.cindy')));
const entry = join(tmp, 'worker.cjs');
writeFileSync(entry, archive['node/worker.cjs']);
const worker = spawn(process.execPath, [entry]);
const lines = createInterface({ input: worker.stdout });
let handler, serial = 0;
const replies = new Map(), calls = new Map();
lines.on('line', line => {
  const { id, result } = JSON.parse(line);
  replies.get(id)({ ok: true, result });
  replies.delete(id);
});
vm.runInNewContext(Buffer.from(archive['main.js']).toString(), { BroadcastChannel: class {}, cindy: {
  onHostMessage(fn) { handler = fn; },
  node: { request({ method, params, callId }) {
    return new Promise(resolve => {
      replies.set(callId, resolve);
      worker.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params, id: callId }) + '\n');
    });
  } },
  send({ callId, result }) { calls.get(callId)(result); calls.delete(callId); },
} });
function cindy(tool, args) {
  const callId = String(++serial);
  return new Promise(resolve => {
    calls.set(callId, resolve);
    handler({ type: 'tool-call', callId, tool, args });
  });
}
const chat = (name, args) => client.callTool({ name, arguments: args });
let browser;
try {
  await vscode.connect(new StdioClientTransport({ command: process.execPath, args: [resolve('dist/mcp-server.js')] }));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(root, 'plugins/skena-canvas/server.cjs')] }));
  const { tools } = await client.listTools();
  const uri = tools.find(t => t.name === 'open_canvas')._meta.ui.resourceUri;
  const html = (await client.readResource({ uri })).contents[0].text;
  assert.equal(html, Buffer.from(archive['ui/page.html']).toString());
  assert.equal(JSON.parse(Buffer.from(archive['ghost.json'])).mcpApps.ui.resources[0].uri, uri);
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
  for (const [host, invoke, peer] of [['ChatGPT', chat, cindy], ['Cindy', cindy, chat], ['SidePanel', chat, cindy]]) {
    for (const name of ['01-garden', '02-media', '03-topology']) {
      const data = readFileSync('tests/fixtures/obsidian-canvas/' + name + '.canvas', 'utf8');
      writeFileSync(file, data);
      const r = await invoke('open_canvas', { path: file });
      assert.equal(r.structuredContent?.nodes, board().nodes.length, JSON.stringify(r).slice(0, 240));
      assert.equal(r.structuredContent.edges, board().edges.length);
      assert.equal(readFileSync(file, 'utf8'), data);
    }
    assert.ok((await invoke('open_canvas', { path: resolve('package.json') })).isError);
    assert.ok((await invoke('refresh_canvas', { session: 'wrong', revision: '' })).isError);
    writeFileSync(file, JSON.stringify({ custom: { keep: 1 }, nodes: [
      { id: 'a', type: 'text', x: 0, y: 0, width: 250, height: 140, text: '初始卡片', extra: 42 },
      { id: 'b', type: 'text', x: 370, y: 0, width: 250, height: 140, text: '行程清单' },
    ], edges: [] }));
    const opened = await invoke('open_canvas', { path: file });
    const side = host === 'SidePanel';
    const resource = { name: '协作 画布.canvas', resourceUri: 'host-resource://local-test' };
    const viewer = tools.find(t => t.name === 'canvas_file');
    assert.deepEqual(viewer._meta['openai/ui'].entrypoints[0].extensions, ['.canvas']);
    const input = await chat('canvas_file', { file: resource });
    assert.deepEqual(input.structuredContent.file, resource);
    const page = await browser.newPage({ viewport: { width: 960, height: 630 } });
    page.setDefaultTimeout(8500);
    page.on('pageerror', e => console.log('page error', e.message));
    page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 200)); });
    await page.exposeFunction('dispatch', (name, args) => invoke(name, args));
    const etag = () => createHash('sha256').update(readFileSync(file)).digest('hex');
    await page.exposeFunction('hostResource', (method, args) => {
      assert.equal(args.uri, resource.resourceUri);
      if (method === 'resources/subscribe') return {};
      if (method === 'resources/read') return { contents: [{ uri: args.uri, text: readFileSync(file, 'utf8'),
        _meta: { 'openai/resource': { etag: etag(), writable: true } } }] };
      assert.equal(method, 'openai/resources/write');
      if (args.ifMatch !== etag()) return { outcome: 'conflict', etag: etag() };
      writeFileSync(file, args.text);
      return { outcome: 'saved', etag: etag() };
    });
    await page.setContent('<iframe style="width:930px;height:580px" sandbox="allow-scripts allow-same-origin"></iframe>');
    await page.evaluate(({ html, opened, side, resource }) => {
      const frame = document.querySelector('iframe');
      const send = o => frame.contentWindow.postMessage({ jsonrpc: '2.0', ...o }, '*');
      window.addEventListener('message', async ({ data: m }) => {
        if (m.method === 'ui/initialize') send({ id: m.id, result: { protocolVersion: m.params.protocolVersion,
          hostInfo: { name: 'smoke', version: '1' }, hostCapabilities: { serverTools: {}, serverResources: {}, experimental: { 'openai/resource': {} } },
          hostContext: { theme: 'dark', displayMode: 'inline' } } });
        if (m.method === 'ui/notifications/initialized') {
          if (side) send({ method: 'ui/notifications/tool-input', params: { arguments: { file: resource } } });
          send({ method: 'ui/notifications/tool-result', params: opened });
        }
        if (m.method?.includes('resources/')) send({ id: m.id, result: await window.hostResource(m.method, m.params) });
        if (m.method === 'tools/call') send({ id: m.id, result: await window.dispatch(m.params.name, m.params.arguments) });
      });
      frame.srcdoc = html;
    }, { html, opened: side ? input : opened, side, resource });
    const ui = page.frameLocator('iframe');
    const first = ui.locator('[data-id="a"].react-flow__node');
    await first.waitFor();
    await page.waitForTimeout(400);
    const second = ui.locator('[data-id="b"].react-flow__node');
    const dots = ui.locator('.react-flow__handle');
    const visibleDots = () => dots.evaluateAll(items => items.filter(el => Number(getComputedStyle(el).opacity) > 0).length);
    await first.hover();
    assert.equal(await visibleDots(), 0);
    await first.click();
    await page.waitForTimeout(150);
    assert.equal(await visibleDots(), 4);
    if (side) {
      const start = await first.locator('.react-flow__handle-right').boundingBox();
      const end = await second.locator('.react-flow__handle-left').boundingBox();
      await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
      await page.mouse.down();
      await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 15 });
      await page.waitForTimeout(160);
      assert.equal(await visibleDots(), 5);
      await page.mouse.up();
      await ui.getByText('已保存', { exact: true }).waitFor();
      assert.equal(board().edges[0].toNode, 'b');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      assert.equal(await visibleDots(), 0);
      await ui.locator('.react-flow__edge-path').waitFor({ state: 'attached' });
    }
    await first.dblclick();
    await ui.locator('.free-card textarea').fill('已编辑 **正文**');
    await page.keyboard.press('Control+Enter');
    await ui.getByText('已保存', { exact: true }).waitFor();
    assert.equal(board().nodes[0].text, '已编辑 **正文**');
    assert.ok((await invoke('save_canvas', { session: opened._meta.session,
      revision: opened.structuredContent.revision, json: '{"nodes":[]}' })).isError);
    if (side) {
      await first.click();
      await ui.getByTitle('给 Agent 留批注').click();
    } else {
      await ui.locator('[data-id="b"].react-flow__node').click();
      await first.click({ button: 'right' });
      await ui.locator('.free-menu').getByText('批注', { exact: true }).click();
    }
    await ui.getByLabel('批注内容').fill('请核对这一条');
    await page.keyboard.press('Control+Enter');
    await ui.getByText('请核对这一条', { exact: true }).waitFor();
    await ui.getByText('已保存', { exact: true }).waitFor();
    assert.equal(await ui.locator('.pending-note').count(), 1);
    const list = await vscode.callTool({ name: 'canvas_list', arguments: { canvasPath: file } });
    assert.match(list.content[0].text, /待处理 @agent .*请核对这一条/);
    const review = (await peer('review_canvas', { path: file })).structuredContent;
    assert.equal(review.pending[0].targets[0], 'a');
    assert.equal(review.pending[0].body, '请核对这一条');
    assert.equal(board().custom.keep, 1);
    assert.equal(board().nodes[0].extra, 42);
    const reply = { path: file, id: review.pending[0].id, revision: review.revision, reply: '已经核实', resolve: true };
    assert.ok(!(await peer('reply_canvas', reply)).isError);
    assert.ok((await peer('reply_canvas', reply)).isError);
    await ui.getByText('已经核实', { exact: false }).first().waitFor();
    assert.equal((await invoke('review_canvas', { path: file })).structuredContent.pending.length, 0);
    assert.equal(await ui.locator('.pending-note').count(), 0);
    await page.screenshot({ path: join(root, host + '.png') });
    const changed = await vscode.callTool({ name: 'canvas_update_node', arguments: {
      canvasPath: file, ref: 'b', content: '来自 VS Code 的更新',
    } });
    assert.equal(board().nodes.find(n => n.id === 'b').text, '来自 VS Code 的更新', JSON.stringify(changed).slice(0,300));
    assert.equal(board().metadata?.sections, undefined);
    await ui.getByText('来自 VS Code 的更新', { exact: true }).waitFor();
    await ui.getByText('其他应用已更新', { exact: true }).waitFor();
    await first.dblclick();
    await ui.locator('.free-card textarea').fill('在本地修改 A');
    await vscode.callTool({ name: 'canvas_update_node', arguments: {
      canvasPath: file, ref: 'b', content: '在外部修改 B',
    } });
    await page.keyboard.press('Control+Enter');
    await ui.getByText('在外部修改 B', { exact: true }).waitFor();
    await ui.getByText('已保存', { exact: true }).waitFor();
    assert.equal(board().nodes.find(n => n.id === 'a').text, '在本地修改 A');
    assert.equal(board().nodes.find(n => n.id === 'b').text, '在外部修改 B');
    await first.dblclick();
    await ui.locator('.free-card textarea').fill('未提交草稿');
    await vscode.callTool({ name: 'canvas_update_node', arguments: {
      canvasPath: file, ref: 'a', content: '磁盘最新版本',
    } });
    await page.keyboard.press('Control+Enter');
    await ui.getByText(/存在冲突/).waitFor();
    await ui.getByText('未提交草稿', { exact: true }).waitFor();
    assert.equal(board().nodes[0].text, '磁盘最新版本');
    await ui.getByText('重新加载', { exact: true }).click();
    await ui.getByText('放弃本地更改并重载', { exact: true }).click();
    await ui.getByText('磁盘最新版本', { exact: true }).waitFor();
    assert.equal(board().nodes[0].text, '磁盘最新版本');
    if (side) {
      writeFileSync(file, readFileSync('tests/fixtures/obsidian-canvas/04-collaboration.canvas'));
      await ui.locator('h2').filter({ hasText: '准备行囊' }).waitFor();
      await ui.locator('.react-flow__controls-fitview').click();
      await page.waitForTimeout(450);
      await page.screenshot({ path: join(root, 'demo.png') });
    }
    await checkImages({ tmp, file, clientPage: page, ui, side });
    await page.close();
    console.log(host, 'passed — open, render, edit, annotate, cross-host reply, refresh, reject stale save');
  }
  await checkImageBoundary(tmp, chat);
} finally {
  await browser?.close();
  await client.close();
  await vscode.close();
  worker.stdin.end();
  if (worker.exitCode == null) await once(worker, 'exit');
  rmSync(tmp, { recursive: true, force: true });
}
