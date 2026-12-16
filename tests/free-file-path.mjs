// node_modules/.bin/esbuild src/extension/freeFilePath.ts --bundle --format=esm --platform=node --outfile=tests/.build/freeFilePath.mjs && node --test tests/free-file-path.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import { freeFilePath } from './.build/freeFilePath.mjs';

test('file references use the vault root when present and otherwise the canvas folder', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'skena-files-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const vault = path.join(root, '笔记库');
  const folder = path.join(vault, '画布');
  const file = path.join(vault, '中文 笔记.md');
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(file, '');
  assert.equal(await freeFilePath(file, folder, root, vault), '中文 笔记.md');
  assert.equal(await freeFilePath(file, folder, root), '../中文 笔记.md');
  assert.equal(await freeFilePath(file, folder), undefined);
  assert.equal(await freeFilePath(vault, folder, root), undefined);
  assert.equal(await freeFilePath(path.join(vault, 'missing'), folder, root), undefined);
  const outside = path.join(root, 'other');
  await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, 'file.md'), '');
  const junction = path.join(vault, 'link');
  await fs.symlink(outside, junction, 'junction');
  assert.equal(await freeFilePath(path.join(junction, 'file.md'), folder, root, vault), undefined);
});
