// dist/release/<version>/ contains only reproducible installation packages.
// Never upload or install them as a build side effect.
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { unzipSync } = createRequire(new URL('../desktop/package.json', import.meta.url))('fflate');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('请在 package.json 设置三段式版本号');
const target = process.platform + '-' + process.arch;
if (!['win32-x64', 'linux-x64'].includes(target)) throw Error('当前只打包 Windows 或 Linux x64 原生依赖');
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });
run(process.env.npm_execpath, 'run', 'typecheck');
run(process.env.npm_execpath, 'run', 'test:canvas');
run('esbuild.config.mjs', '--production');
run('--test', 'tests/restricted.mjs');
run('tests/restricted-ui.mjs');
run(process.env.npm_execpath, '--prefix', 'desktop', 'run', 'build');
run('tests/desktop.mjs');
run('tests/cindy.cjs');
const vsix = 'dist/skena-' + target + '.vsix';
run('node_modules/@vscode/vsce/vsce', 'package', '--target', target, '--out', vsix,
  '--githubBranch', 'main');
const packages = [
  [vsix, 'extension/package.json', 'skena-' + version + '-' + target + '.vsix'],
  ['dist/desktop/skena-chatgpt.zip', 'plugins/skena-canvas/.codex-plugin/plugin.json', 'skena-chatgpt-' + version + '.zip'],
  ['dist/desktop/skena-canvas.cindy', 'ghost.json', 'skena-canvas-' + version + '.cindy'],
].map(([file, manifest, name]) => {
  const bytes = readFileSync(file);
  const entry = unzipSync(bytes, { filter: f => f.name === manifest })[manifest];
  if (!entry || JSON.parse(Buffer.from(entry).toString()).version !== version) throw Error(name + ' 版本校验失败');
  return { name, bytes };
});
const out = join('dist', 'release', version);
mkdirSync(out, { recursive: true });
for (const { name, bytes } of packages) {
  writeFileSync(join(out, name), bytes);
  console.log('已验证', join(out, name));
}
