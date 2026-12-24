import React, { useSyncExternalStore } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { imagePath } from '../src/shared/canvasImage';

// Updated independently of FreeCanvas to keep drafts, undo and selection intact.
// Restricted VS Code never supplies previews.
let images = {};
const listeners = new Set();
function subscribe(handler) {
  listeners.add(handler);
  return () => listeners.delete(handler);
}
export function setImages(next) {
  images = next;
  listeners.forEach(fn => fn());
}
export function useFileContent(uri) {
  const key = imagePath(uri);
  const resourceUri = useSyncExternalStore(subscribe, () => key && images[key]);
  return resourceUri ? { status: 'loaded', fileType: 'image', resourceUri } : { status: 'idle' };
}

function Image({ src, alt, title }) {
  const { resourceUri } = useFileContent(src);
  return resourceUri ? <img src={resourceUri} alt={alt || ''} title={title} draggable={false} />
    : <span title={src}>{alt || '图片'}</span>;
}
// No raw HTML or automatic network requests.
const components = { img: Image, a: ({ children }) => <span>{children}</span> };
export const MarkdownRenderer = ({ content }) =>
  <div className="skena-markdown"><Markdown remarkPlugins={[remarkGfm]} components={components}>{content}</Markdown></div>;
