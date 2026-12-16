import { parseBoard } from '../src/shared/restrictedBoard';
export const limit = 512 * 1024;
export function decode(raw) {
  if (new TextEncoder().encode(raw).length > limit) throw Error('此版本支持不超过 512 KiB 的画布。');
  return parseBoard(raw);
}
