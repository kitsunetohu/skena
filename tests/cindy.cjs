// Run after the desktop build. The packaged worker writes only a synthetic board.
const { chromium } = require(process.cwd() + '/desktop/node_modules/playwright-core');
const fs = require('fs'),
  path = require('path'),
  assert = require('assert/strict');
const { unzipSync } = require('../desktop/node_modules/fflate');
const archive = unzipSync(fs.readFileSync('dist/desktop/skena-canvas.cindy'));
const read = (n) => Buffer.from(archive[n]).toString();
const manifest = JSON.parse(read('ghost.json'));
assert.deepEqual(manifest.fileOpener.extensions, ['.canvas']);
assert.equal(manifest.taskView.html, 'sidebar.html');
const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'skena-check-'));
const sample = tmp + '/演示.canvas';
const entry = path.join(tmp, 'worker.cjs');
fs.writeFileSync(entry, archive['node/worker.cjs']);
const worker = require('child_process').spawn(process.execPath, [entry]);
let id = 0;
const pending = new Map();
require('readline')
  .createInterface({ input: worker.stdout })
  .on('line', (l) => {
    const { id, result } = JSON.parse(l);
    pending.get(id)({ ok: true, result });
    pending.delete(id);
  });
function rpc({ method, params }) {
  return new Promise((r) => {
    pending.set(++id, r);
    worker.stdin.write(JSON.stringify({ id, method, params, jsonrpc: '2.0' }) + '\n');
  });
}
(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    for (const theme of ['light', 'dark']) {
      const board = {
        nodes: [
          { id: 'a', x: 0, y: 0, width: 260, height: 140, type: 'text', text: '双击试试' },
          { id: 'b', x: 340, y: 0, width: 260, height: 140, type: 'text', text: '## 💬 @agent [ ]\n\n检查' },
        ],
        edges: [{ id: 'e', fromNode: 'a', toNode: 'b', fromSide: 'right', toSide: 'left' }],
      };
      fs.writeFileSync(sample, JSON.stringify(board));
      const ctx = await browser.newContext({ colorScheme: theme, viewport: { width: 405, height: 700 } });
      await ctx.route('**/*', (route) => {
        const key = new URL(route.request().url()).pathname.slice(1);
        const asset = ['sidebar.js', 'sidebar.css', 'sidebar.html', 'main.js', 'ui/page.html'].includes(key);
        const type = key.endsWith('.css')
          ? 'text/css'
          : key.endsWith('.js')
            ? 'text/javascript'
            : 'text/html';
        return route.fulfill({
          contentType: type + '; charset=utf-8',
          headers: {
            'Content-Security-Policy':
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'none'; img-src 'self' data:",
          },
          body: asset ? read(key) : '<html><body></body></html>',
        });
      });
      const page = await ctx.newPage(),
        side = await ctx.newPage();
      for (const p of [side, page]) {
        p.setDefaultTimeout(5000);
        p.on('pageerror', (e) => console.error(e.message));
        p.on('console', (m) => {
          if (m.type() === 'error') console.log(m.text().slice(0, 130));
        });
      }
      await page.exposeFunction('rpc', rpc);
      await page.goto('https://canvas.test/');
      await page.evaluate(() => {
        window.cindy = {
          node: { request: window.rpc },
          onHostMessage: (f) => (window.handler = f),
          taskView: async () => ({ ok: true, sessionId: 'task' }),
          send: (m) => (window.reply = m),
        };
      });
      await page.addScriptTag({ url: '/main.js' });
      await side.goto('https://canvas.test/sidebar.html?session=task');
      const result = await page.evaluate(async (path) => {
        await handler({
          type: 'tool-call',
          callId: 'test',
          tool: 'open_canvas',
          args: { path, session_context: { session_id: 'task', workdir_is_local: true } },
        });
        return reply.result;
      }, sample);
      console.log(theme, result.structuredContent?.sidebar, await side.locator('output').textContent());
      assert.equal(result.structuredContent?.sidebar.state, 'rendered');
      await page.evaluate(
        ({ result, theme }) => {
          const frame = document.createElement('iframe');
          frame.width = '380';
          frame.height = '590';
          const send = (o) => frame.contentWindow.postMessage({ jsonrpc: '2.0', ...o }, '*');
          window.addEventListener('message', async ({ data: m }) => {
            if (m.method === 'ui/initialize')
              send({
                id: m.id,
                result: {
                  protocolVersion: m.params.protocolVersion,
                  hostInfo: { name: 'Cindy', version: '0.1.184' },
                  hostCapabilities: { serverTools: {} },
                  hostContext: { theme, displayMode: 'inline' },
                },
              });
            if (m.method === 'ui/notifications/initialized')
              send({ method: 'ui/notifications/tool-result', params: result });
            if (m.method === 'tools/call')
              send({
                id: m.id,
                result: (await rpc({ method: m.params.name, params: m.params.arguments })).result,
              });
          });
          frame.src = '/ui/page.html';
          document.body.appendChild(frame);
        },
        { result, theme },
      );
      for (const p of [side, page.frameLocator('iframe')]) {
        const node = p.locator('.react-flow__node[data-id="a"]');
        await node.waitFor();
        assert.equal(await node.evaluate(el=>el.ownerDocument.body.classList.contains('vscode-light')),theme==='light');
        const icons = await p
          .locator('[data-icon]')
          .evaluateAll((list) =>
            list
              .filter((s) => s.getBoundingClientRect().width)
              .map((s) => (s.querySelector('path').getTotalLength() > 0 ? s.dataset.icon : 'missing')),
          );
        console.log(icons.join(' '));
        assert.deepEqual(icons, ['search', 'undo', 'redo', 'settings-gear', 'text-size', 'link']);
        await new Promise((r) => setTimeout(r, 420));
        await node.dblclick();
        const field = p.locator('textarea').first();
        const change = (p === side ? '侧栏' : '对话') + theme;
        await field.fill(change);
        await field.press('Control+Enter');
        for (let i = 0; i < 40 && !fs.readFileSync(sample, 'utf8').includes(change); i++)
          await new Promise((r) => setTimeout(r, 100));
        assert.equal(JSON.parse(fs.readFileSync(sample, 'utf8')).nodes[0].text, change);
        if (p === side)
          await page.frameLocator('iframe').getByText(change, { exact: true }).waitFor({ timeout: 6000 });
      }
      await page.evaluate(async (path) => {
        await handler({ type: 'event', name: 'open-file', requestId: 'open', data: { path } });
        if (reply.type !== 'file-open-result' || reply.ok !== true) throw Error('file open');
      }, sample);
      console.log('passed');
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    worker.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
