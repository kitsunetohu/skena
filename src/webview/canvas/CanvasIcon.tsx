// Geometry uses currentColor for both host themes, with no font or remote asset.
const iconPaths: Record<string, string> = {
  'text-size': 'M3 6V4h12v2M9 4v16m-3 0h6m2-7v-2h8v2m-4-2v9m-2 0h4',
  'file-add': 'M13 21H4V3h10l5 5v4m-6-9v6h6m-1 5v8m-4-4h8',
  'file-media': 'M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M16 8h.1v.1H16Z',
  'file-text': 'M4 3h10l6 6v12H4ZM14 3v6h6M8 12h8M8 16h6',
  'group-by-ref-type': 'M3 4h18v16H3ZM7 8h5v5H7ZM14 11h4v5h-4Z',
  link: 'M10 14l4-4M9 8l3-3a5 5 0 0 1 7 7l-3 3m-1 1-3 3a5 5 0 0 1-7-7l3-3',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  undo: 'M9 5 3 10l6 5M3 10h11q7 0 7 8',
  redo: 'M15 5l6 5-6 5m6-5H10q-7 0-7 8',
  'settings-gear': 'M3 6h3m4 0h11M6 4h4v4H6ZM3 12h11m4 0h3m-7-2h4v4h-4ZM3 18h4m4 0h10M7 16h4v4H7Z',
  lock: 'M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 4v3',
  edit: 'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
  replace: 'M3 7h17l-4-4M21 17H4l4 4',
  'clear-all': 'M3 5h18M3 11h9M3 17h6m5-4 7 7m0-7-7 7',
  comment: 'M3 4h18v13H10l-6 4v-4H3ZM7 9h10M7 13h6',
  ellipsis: 'M5 12h.01M12 12h.01M19 12h.01',
};
export function CanvasIcon({ name }: { name: string }) {
  return (
    <svg
      data-icon={name}
      width="17"
      height="17"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0, verticalAlign: 'middle' }}
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'ellipsis' ? 3.6 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}
