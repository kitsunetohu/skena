// Run with node --test tests/local-canvas.mjs after building the desktop plugin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

test('browser bridge only reads and saves the selected canvas with origin, token and revision', { timeout: 15000 }, async t => {
  const dir = mkdtempSync('dist/desktop/check-');
  const path = join(dir, 'a.canvas');
  writeFileSync(path, '{"nodes":[],"edges":[]}');
  const proc = spawn(process.execPath, ['dist/desktop/plugins/skena-canvas/local.cjs', path]);
  t.after(async () => {
    if (proc.exitCode == null) { proc.kill(); await once(proc, 'exit'); }
    rmSync(dir, { recursive: true, force: true });
  });
  const [url] = await once(createInterface({ input: proc.stdout }), 'line');
  const { origin, hash } = new URL(url);
  const post = (body, source = origin, token = hash.slice(1)) => fetch(origin + '/canvas', {
    method: 'POST', headers: { Origin: source, Authorization: 'Bearer ' + token }, body: JSON.stringify(body),
  });
  const read = { name: 'refresh_canvas', revision: '' };
  assert.equal((await post(read, 'https://example.org')).status, 403);
  assert.equal((await post(read, origin, 'invalid')).status, 403);
  assert.equal((await post({ name: 'open_canvas', path })).status, 403);
  const data = await (await post(read)).json();
  const revision = data.structuredContent.revision;
  const save = { name: 'save_canvas', revision, json: '{"nodes":[],"edges":[],"test":1}' };
  assert.ok((await (await post(save)).json()).structuredContent.revision !== revision);
  assert.ok((await (await post(save)).json()).isError);
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).test, 1);
});
