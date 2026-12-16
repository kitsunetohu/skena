import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// No VS Code URI resolver, raw HTML or automatic network requests in either host.
export const useFileContent = () => ({ status: 'idle' });
const components = {
  img: ({ alt }) => <span>{alt || '图片'}</span>,
  a: ({ children }) => <span>{children}</span>,
};
export const MarkdownRenderer = ({ content }) =>
  <div className="skena-markdown"><Markdown remarkPlugins={[remarkGfm]} components={components}>{content}</Markdown></div>;
