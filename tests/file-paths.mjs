// - run: npx esbuild src/extension/filePaths.ts --bundle --platform=node --format=esm --outfile=tests/.build/filePaths.mjs && node --test tests/file-paths.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { WATCH_IGNORED, vaultRoot, vaultUriFor, urisForChangedFile } from './.build/filePaths.mjs';

test('the vault watcher skips dot entries and whole node_modules, __pycache__ and dist folders', () => {
  for (const p of [
    '/home/u/vault/.git/HEAD',
    '/home/u/vault/.obsidian',
    '/home/u/vault/node_modules/x/index.js',
    '/home/u/vault/pkg/__pycache__/m.cpython-311.pyc',
    '/home/u/vault/web/dist',
    '/home/u/vault/web/dist/app.js',
    'C:\\vault\\web\\dist\\app.js',
  ]) assert.ok(WATCH_IGNORED.test(p), p);
});

test('the vault watcher keeps a file whose name only contains dist, node_modules or __pycache__', () => {
  for (const p of [
    '/home/u/projects/demo/diary/garden-distance-guide.md',
    '/home/u/vault/distributions/normal.md',
    '/home/u/vault/notes/redistribute.md',
    '/home/u/vault/notes/about-node_modules.md',
    '/home/u/vault/my__pycache__notes.md',
    '/home/u/vault/knowledge/garden-layout-notes.md',
  ]) assert.ok(!WATCH_IGNORED.test(p), p);
});

const HOME = path.resolve('/home/u');
const M4 = '/home/u/projects/demo/knowledge/garden-layout-notes.md';

test('a configured vault path is expanded from ~ and loses a trailing slash', () => {
  assert.equal(vaultRoot('~/projects/demo/', HOME), path.join(HOME, 'projects', 'demo'));
  assert.equal(vaultRoot('~/projects/demo', HOME), path.join(HOME, 'projects', 'demo'));
  assert.equal(vaultRoot('/data/vault//', HOME), path.resolve('/data/vault'));
  assert.equal(vaultRoot('~', HOME), HOME);
});

test('a file in a vault configured with a trailing slash maps to its vault uri', () => {
  const roots = [['demo', vaultRoot('~/projects/demo/', HOME)]];
  assert.equal(vaultUriFor(roots, M4), 'vault://demo/knowledge/garden-layout-notes.md');
  // - a root passed as configured, slash and all, gives the same answer
  assert.equal(vaultUriFor([['demo', '/home/u/projects/demo/']], M4), 'vault://demo/knowledge/garden-layout-notes.md');
});

test('the vault with the longest matching root wins, whatever the order', () => {
  const parent = ['projects', '/home/u/projects'];
  const child  = ['demo', '/home/u/projects/demo'];
  assert.equal(vaultUriFor([parent, child], M4), 'vault://demo/knowledge/garden-layout-notes.md');
  assert.equal(vaultUriFor([child, parent], M4), 'vault://demo/knowledge/garden-layout-notes.md');
  assert.equal(vaultUriFor([parent, child], '/home/u/projects/garden/a.md'), 'vault://projects/garden/a.md');
});

test('a file outside every vault, or in a folder that only starts like one, has no vault uri', () => {
  const roots = [['demo', '/home/u/projects/demo']];
  assert.equal(vaultUriFor(roots, '/home/u/projects/demo2/a.md'), null);
  assert.equal(vaultUriFor(roots, '/home/u/projects/garden/a.md'), null);
  assert.equal(vaultUriFor(roots, '/home/u/projects/demo'), null);
});

// - a vault folder, the same folder reached through a symlink, and a canvas three levels below their parent
function scene() {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'skena-file-paths-')));
  fs.mkdirSync(path.join(tmp, 'demo', 'knowledge'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'demo', 'knowledge', 'a.md'), 'a');
  fs.writeFileSync(path.join(tmp, 'demo', 'knowledge', 'b.md'), 'b');
  fs.symlinkSync(path.join(tmp, 'demo'), path.join(tmp, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  const canvasDir = path.join(tmp, 'garden', 'plans', 'review');
  fs.mkdirSync(canvasDir, { recursive: true });
  const vaults = { demo: path.join(tmp, 'demo'), linked: path.join(tmp, 'linked') };
  // - stands in for FileResolver.resolve: vault, notion (no file), absolute, canvas-relative
  const resolve = uri => {
    const m = /^vault:\/\/([^/]+)\/(.*)$/.exec(uri);
    if (m) return vaults[m[1]] ? path.join(vaults[m[1]], m[2]) : null;
    return path.isAbsolute(uri) ? uri : path.resolve(canvasDir, uri);
  };
  return { tmp, resolve, done: () => fs.rmSync(tmp, { recursive: true, force: true }) };
}

test('every node uri that names the changed file is returned, in the form the node stores it', () => {
  const { tmp, resolve, done } = scene();
  try {
    const uris = [
      'vault://demo/knowledge/a.md',
      '../../../demo/knowledge/a.md',
      path.join(tmp, 'demo', 'knowledge', 'a.md'),
      'vault://linked/knowledge/a.md',
      'vault://demo/knowledge/b.md',
      'vault://notion/abc123',
      'vault://unknown/knowledge/a.md',
    ];
    const want = uris.slice(0, 4);
    assert.deepEqual(urisForChangedFile(uris, resolve, path.join(tmp, 'demo', 'knowledge', 'a.md')), want);
    // - the change may be reported through the symlink, or with a doubled slash
    assert.deepEqual(urisForChangedFile(uris, resolve, path.join(tmp, 'linked', 'knowledge', 'a.md')), want);
    assert.deepEqual(urisForChangedFile(uris, resolve, `${tmp}/demo//knowledge/a.md`), want);
  } finally { done(); }
});

test('a uri listed by several nodes is returned once, and a file nobody shows gives nothing', () => {
  const { tmp, resolve, done } = scene();
  try {
    const uris = ['vault://demo/knowledge/a.md', 'vault://demo/knowledge/a.md', './a.md'];
    assert.deepEqual(urisForChangedFile(uris, resolve, path.join(tmp, 'demo', 'knowledge', 'a.md')), ['vault://demo/knowledge/a.md']);
    assert.deepEqual(urisForChangedFile(uris, resolve, path.join(tmp, 'demo', 'knowledge', 'b.md')), []);
  } finally { done(); }
});

test('a file that no longer exists still matches the nodes that name it', () => {
  const { tmp, resolve, done } = scene();
  try {
    const gone = path.join(tmp, 'demo', 'knowledge', 'gone.md');
    assert.deepEqual(urisForChangedFile(['vault://demo/knowledge/gone.md', '../../../demo/knowledge/gone.md'], resolve, gone),
      ['vault://demo/knowledge/gone.md', '../../../demo/knowledge/gone.md']);
  } finally { done(); }
});
