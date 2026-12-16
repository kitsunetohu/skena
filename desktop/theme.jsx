import React, { useSyncExternalStore } from 'react';

const options = [
  ['auto', '跟随 Cindy'],
  ['light', '始终浅色'],
  ['dark', '始终深色'],
];
let host = 'dark',
  choice,
  generation = 0,
  saving = false,
  error = '';
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const themeGeneration = () => generation;

function apply() {
  const effective = !choice || choice === 'auto' ? host : choice;
  document.body.classList.toggle('vscode-light', effective === 'light');
  document.body.style.colorScheme = effective;
  if (choice) document.body.dataset.canvasTheme = choice;
}
function changed() {
  generation++;
  apply();
  for (const notify of listeners) notify();
}
export function hostTheme(value) {
  host = value === 'light' ? 'light' : 'dark';
  apply();
}
export function receiveTheme(value) {
  if (saving || choice === value || !options.some(([id]) => id === value)) return;
  choice = value;
  error = '';
  changed();
}

async function select(value, save) {
  if (saving || choice === value) return;
  const previous = choice;
  saving = true;
  choice = value;
  error = '';
  changed();
  try {
    if ((await save(value)) !== value) throw Error();
  } catch {
    choice = previous;
    error = '主题未保存，请重试';
  } finally {
    saving = false;
    changed();
  }
}

export function ThemeControl({ save }) {
  useSyncExternalStore(subscribe, themeGeneration);
  // Only the Cindy bridge supplies a preference. Other editors keep their own theme.
  if (!choice) return null;
  return (
    <div className="canvas-theme" role="group" aria-label="画布主题">
      <span>画布主题</span>
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          disabled={saving}
          aria-pressed={choice === id}
          onClick={() => select(id, save)}
        >
          <i aria-hidden="true" data-swatch={id} />
          {label}
          {choice === id && <small aria-hidden="true">✓</small>}
        </button>
      ))}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
