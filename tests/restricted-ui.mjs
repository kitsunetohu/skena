// Exercise the production bundle with a simulated VS Code document bridge.
import { chromium } from '../desktop/node_modules/playwright-core/index.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
    const page = await browser.newPage({ viewport: { width: 1390, height: 818 } });
    page.setDefaultTimeout(8500);
    await page.setContent('<div id="root"></div>');
    await page.evaluate(board => {
        window.board = board;
        window.writes = [];
        window.loadBoard = version => window.postMessage({ type: 'load', version, text: JSON.stringify(window.board) }, '*');
        window.acquireVsCodeApi = () => ({ postMessage(m) {
                if (m.type === 'ready')
                    window.loadBoard(1);
                if (m.type === 'saveCanvas') {
                    window.writes.push(m);
                    window.board = structuredClone(m.canvas);
                    window.postMessage({ type: 'saved', seq: m.seq, version: m.baseVersion + 1, dirty: true }, '*');
                }
            } });
    }, JSON.parse(readFileSync('tests/fixtures/obsidian-canvas/05-stargazing.canvas', 'utf8')));
    await page.addStyleTag({ path: 'dist/restricted/canvas.css' });
    await page.addScriptTag({ path: 'dist/restricted/canvas.js' });
    await page.getByText('周末观星计划').waitFor();
    await page.waitForTimeout(400);
    const card = page.locator('[data-id="ac00000000000001"].react-flow__node');
    await card.dblclick();
    await page.locator('.free-card textarea').fill('本地草稿');
    await page.evaluate(() => { window.board.nodes[1].text = '远端编辑'; window.loadBoard(2); });
    await page.waitForTimeout(150);
    await page.keyboard.press('Control+Enter');
    await page.getByText('待保存 · Ctrl+S').waitFor();
    assert.deepEqual(await page.evaluate(() => window.writes.map(w => [w.baseVersion, w.canvas.nodes[0].text, w.canvas.nodes[1].text])), [[2, '本地草稿', '远端编辑']]);
    await page.evaluate(() => window.postMessage({ type: 'persisted' }, '*'));
    await page.getByText('已保存').waitFor();
    await card.dblclick();
    await page.locator('.free-card textarea').fill('冲突草稿');
    await page.evaluate(() => { window.board.nodes[0].text = '外部新版本'; window.loadBoard(4); });
    await page.waitForTimeout(150);
    await page.keyboard.press('Control+Enter');
    await page.getByText(/存在冲突/).waitFor();
    assert.equal(await page.evaluate(() => window.writes.length), 1);
    await page.getByText('重新加载').click();
    await page.getByText('放弃草稿并重载').click();
    await page.getByText('外部新版本').waitFor();
    console.log('Restricted WebView UI passed');
}
finally {
    await browser.close();
}
