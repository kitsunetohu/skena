import { lstat, open, realpath } from 'node:fs/promises';
import { join, relative as difference } from 'node:path';
import { imageLimit, imageMime } from '../shared/canvasImage';

// 'relative' is already normalized by imagePath. Check every component before
// descending, including Windows junctions, then verify the opened file identity.
export async function readCanvasImage(root: string, relative: string, remaining = imageLimit) {
  let file = await realpath(root);
  for (const part of relative.split('/')) {
    if (!part || part === '..' || /[:\\/]/.test(part)) return;
    file = join(file, part);
    if ((await lstat(file)).isSymbolicLink()) return;
  }
  const info = await lstat(file);
  if (!info.isFile() || info.nlink !== 1 || !info.size || info.size > Math.min(imageLimit, remaining) ||
      difference(file, await realpath(file)) !== '') return;
  const handle = await open(file, 'r');
  try {
    const actual = await handle.stat();
    if (actual.dev !== info.dev || actual.ino !== info.ino || actual.size !== info.size) return;
    const bytes = Buffer.alloc(info.size);
    const { bytesRead } = await handle.read(bytes, 0, info.size, 0);
    const mime = bytesRead === info.size && imageMime(file, bytes);
    if (mime) return { size: bytesRead, uri: 'data:' + mime + ';base64,' + bytes.toString('base64') };
  } finally {
    await handle.close();
  }
}
