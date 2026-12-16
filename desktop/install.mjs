// Run from an extracted local marketplace. Keep the directory in place after installation.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync, existsSync } from 'node:fs';

const cwd = dirname(fileURLToPath(import.meta.url));
const plugin = join(cwd, 'plugins', 'skena-canvas');
if (!existsSync(join(plugin, 'server.cjs'))) throw Error('请在解压后的插件目录中运行安装器。');
writeFileSync(join(plugin, '.mcp.json'), JSON.stringify({ mcpServers: {
  skena_canvas: { command: process.execPath, args: [join(plugin, 'server.cjs')] }
} }, null, 2));
function run(args) {
  const options = { cwd, stdio: 'inherit' };
  if (process.platform === 'win32') execFileSync('cmd.exe', ['/d', '/c', 'codex', 'plugin', ...args], options);
  else execFileSync('codex', ['plugin', ...args], options);
}
run(['marketplace', 'add', '.']);
run(['add', 'skena-canvas@skena-local']);
