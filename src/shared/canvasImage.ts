// Decode once, before validating. No schemes, UNC, device names or parent traversal.
export function imagePath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value || value.length > 2048) return;
  let path: string;
  try { path = decodeURIComponent(value).replace(/\\/g, '/'); } catch { return; }
  if (!/\.(svg|png|gif|jpe?g|webp)$/i.test(path) || /[<>:"|?*\x00-\x1f]/.test(path)) return;
  const parts = path.split('/').filter(part => part !== '.');
  if (parts.some(p => !p || /[. ]$/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p))) return;
  return parts.join('/');
}

export const imageLimit = 4 * 1024 * 1024;
export const totalLimit = 12 * 1024 * 1024;

// Only use the result as an image source, never as HTML, a document or a link.
export function imageMime(path: string, bytes: Uint8Array): string | undefined {
  const starts = (...sig: number[]) => sig.every((v, i) => bytes[i] === v);
  switch (path.split('.').pop()?.toLowerCase()) {
    case 'png': return starts(137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png' : undefined;
    case 'jpg': case 'jpeg': return starts(255, 216, 255) ? 'image/jpeg' : undefined;
    case 'gif': return starts(71, 73, 70, 56) ? 'image/gif' : undefined;
    case 'webp': return starts(82, 73, 70, 70) && bytes[8] === 87 && bytes[9] === 69 &&
      bytes[10] === 66 && bytes[11] === 80 ? 'image/webp' : undefined;
    case 'svg': {
      const head = new TextDecoder().decode(bytes.subarray(0, 8192));
      if (/^\s*(?:<\?xml[^>]*>\s*)?(?:<!--(?:(?!-->)[\s\S])*-->\s*)*(?:<!DOCTYPE\s+svg[^>]*>\s*)?<svg[\s>]/i.test(head))
        return 'image/svg+xml';
    }
  }
}
