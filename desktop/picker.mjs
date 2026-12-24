import { imageLimit, totalLimit, imageMime } from '../src/shared/canvasImage';
import { imageRefs } from './images.mjs';

// File entrypoints only get an opaque handle for the board. Accept explicit
// selections in memory, matching unambiguous names without guessing local paths.
export function imagePicker(setImages, show) {
  const button = document.querySelector('#images');
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.multiple = true;
  picker.accept = '.png,.svg,.jpg,.jpeg,.gif,.webp';
  let refs = [], images = {};
  button.onclick = () => picker.click();
  picker.onchange = async () => {
    const files = [...picker.files];
    picker.value = '';
    const active = refs;
    let remaining = totalLimit;
    const next = {};
    for (const file of files) {
      const matches = active.filter(ref => ref.split('/').pop() === file.name);
      if (matches.length !== 1 || file.size > Math.min(remaining, imageLimit)) continue;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const mime = imageMime(file.name, bytes);
        if (!mime) continue;
        const reader = new FileReader();
        const uri = await new Promise((resolve, reject) => {
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(new Blob([bytes], { type: mime }));
        });
        remaining -= file.size;
        next[matches[0]] = uri;
      } catch { /* An unreadable selection must not interrupt editing. */ }
    }
    if (active !== refs) return;
    if (!Object.keys(next).length) return show('未匹配到图片，请选择画布引用的同名图片');
    images = next;
    setImages(images);
    show('已载入 ' + Object.keys(next).length + ' / ' + refs.length + ' 张图片');
  };
  return board => {
    refs = imageRefs(board);
    button.hidden = !refs.length;
    images = Object.fromEntries(refs.filter(k => images[k]).map(k => [k, images[k]]));
    setImages(images);
  };
}
