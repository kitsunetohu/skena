import * as fs from 'node:fs/promises';
import * as path from 'node:path';

function inside(root: string, file: string): boolean {
  const rel = path.relative(root, file);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

// A webview can send arbitrary paths. Check both the path on the board and
// its real target (including junctions) before adding a local reference.
export async function freeFilePath(file: string, canvasDir: string, workspace?: string, vault?: string): Promise<string | undefined> {
  const root = vault ?? workspace ?? canvasDir;
  if (!path.isAbsolute(file) || !inside(root, file)) return;
  try {
    const [boundary, target] = await Promise.all([fs.realpath(root), fs.realpath(file)]);
    if (!inside(boundary, target) || !(await fs.stat(target)).isFile()) return;
    return path.relative(vault ?? canvasDir, file).split(path.sep).join('/');
  } catch {
    return;
  }
}
