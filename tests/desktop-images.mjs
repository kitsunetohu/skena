import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="110" height="54" onload="window.imageRan=true">' +
  '<script>window.imageRan=true</script><rect width="110" height="54" fill="teal"/></svg>';
const png = readFileSync('icons/icon.png');
const box = { y: 10, width: 220, height: 180 };
const text = '![数据库](./assets/postgresql.svg)\n\n![图标][logo]\n\n[logo]: assets/中文%20图.png';

export async function checkImages({ tmp, file, clientPage, ui, side }) {
  const assets = join(tmp, 'assets');
  mkdirSync(assets, { recursive: true });
  const files = [join(assets, 'postgresql.svg'), join(assets, '中文 图.png')];
  writeFileSync(files[0], svg);
  writeFileSync(files[1], png);
  writeFileSync(join(assets, 'other.svg'), svg.replace('teal', 'navy'));
  const board = {
    nodes: [
      { ...box, x: 0, type: 'text', id: 'md', text },
      { ...box, x: 250, type: 'file', id: 'pic', file: './assets/中文 图.png' },
      { ...box, x: 500, type: 'group', id: 'bg', background: 'assets/postgresql.svg', backgroundStyle: 'ratio' },
    ], edges: [],
  };
  writeFileSync(file, JSON.stringify(board));
  const card = id => ui.locator('.react-flow__node[data-id="' + id + '"]');
  await card('md').waitFor();
  if (side) {
    assert.equal(await ui.locator('.free-body img').count(), 0);
    const pending = clientPage.waitForEvent('filechooser');
    await ui.getByText('载入图片', { exact: true }).click();
    await (await pending).setFiles(files);
  }
  const images = ui.locator('.free-body img');
  await images.nth(2).waitFor();
  assert.deepEqual(await images.evaluateAll(async items => Promise.all(items.map(async img => {
    await img.decode();
    return img.naturalWidth > 0 && img.src.startsWith('data:image/');
  }))), [true, true, true]);
  const bg = await card('bg').locator('.free-group').evaluate(el => [el.style.backgroundImage, el.style.backgroundSize]);
  assert.ok(bg[0].includes('data:image/svg+xml;base64,'));
  assert.equal(bg[1], 'contain');
  assert.equal(await images.first().evaluate(el => !!el.ownerDocument.defaultView.imageRan), false);
  assert.equal(await ui.locator('.free-card script, .free-card svg[onload]').count(), 0);
  await card('md').dblclick();
  const area = ui.locator('.free-card textarea');
  assert.equal(await area.inputValue(), text);
  await area.fill(text + '\n\n更新说明');
  await clientPage.keyboard.press('Control+Enter');
  await ui.getByText('已保存', { exact: true }).waitFor();
  assert.equal(JSON.parse(readFileSync(file)).nodes[0].text, text + '\n\n更新说明');
  assert.ok(!readFileSync(file, 'utf8').includes('base64'));
  await card('pic').dblclick();
  const replacement = side ? './assets/postgresql.svg' : './assets/other.svg';
  await area.fill(replacement);
  await clientPage.keyboard.press('Control+Enter');
  await card('pic').locator('img[src^="data:image/svg+xml"]').waitFor();
  await ui.getByText('已保存', { exact: true }).waitFor();
  assert.equal(JSON.parse(readFileSync(file)).nodes[1].file, replacement);
  console.log('Image decoding, group background, safe SVG and editable references passed');
}

export async function checkImageBoundary(tmp, chat) {
  const dir = join(tmp, 'restricted');
  mkdirSync(dir);
  const file = join(dir, 'images.canvas');
  writeFileSync(join(dir, 'allowed.svg'), svg);
  writeFileSync(join(dir, 'unused.svg'), svg);
  writeFileSync(join(dir, 'fake.png'), 'not a png');
  writeFileSync(join(dir, 'oversize.svg'), svg + ' '.repeat(4 * 1024 * 1024));
  symlinkSync(join(tmp, 'assets'), join(dir, 'escape'), 'junction');
  const bad = ['../assets/postgresql.svg', '%2e%2e%2fassets/postgresql.svg', 'escape/postgresql.svg',
    join(tmp, 'assets', 'postgresql.svg'), 'file:///etc/test.png', 'https://example.invalid/a.png',
    '//host/image.svg', 'fake.png', 'oversize.svg', 'allowed.svg:stream.svg', 'missing.svg'];
  writeFileSync(file, JSON.stringify({ nodes: [
    { ...box, x: 0, type: 'text', id: 'test', text: '![ok](allowed.svg) `![code](unused.svg)`' },
    ...bad.map((file, i) => ({ ...box, x: i * 300, type: 'file', id: String(i), file })),
  ] }));
  const opened = await chat('open_canvas', { path: file });
  const result = await chat('refresh_canvas', { session: opened._meta.session, revision: '' });
  assert.deepEqual(Object.keys(result._meta.images), ['allowed.svg']);
  for (const data of [opened, result.structuredContent, result.content, await chat('review_canvas', { path: file })])
    assert.ok(!JSON.stringify(data).includes('base64,'));
  console.log('Image allowlist, traversal, junction, size, format and private responses passed');
}
