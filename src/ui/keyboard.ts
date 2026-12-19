import type { ViewControls } from './pointer';

export interface KeyboardControls extends ViewControls {
  resetView(): void;
}

export const ZOOM_STEP = 1.25;

export const shortcuts = [
  { action: 'left', keys: ['ArrowLeft'], display: '←', label: 'Pan left' },
  { action: 'right', keys: ['ArrowRight'], display: '→', label: 'Pan right' },
  { action: 'up', keys: ['ArrowUp'], display: '↑', label: 'Pan up' },
  { action: 'down', keys: ['ArrowDown'], display: '↓', label: 'Pan down' },
  { action: 'in', keys: ['+', '='], display: '+', label: 'Zoom in' },
  { action: 'out', keys: ['-', '_'], display: '−', label: 'Zoom out' },
  { action: 'reset', keys: ['0'], display: '0', label: 'Reset view' },
  { action: 'add', keys: ['n'], display: 'N', label: 'Add expression' },
  { action: 'play', keys: [' '], display: 'Space', label: 'Play or pause' },
  { action: 'theme', keys: ['t'], display: 'T', label: 'Next theme' },
  { action: 'save', keys: ['s'], display: 'S', label: 'Save graph' },
  { action: 'link', keys: ['l'], display: 'L', label: 'Copy link' },
  { action: 'help', keys: ['?'], display: '?', label: 'Keyboard shortcuts' },
  { action: 'escape', keys: ['Escape'], display: 'Esc', label: 'Close help or leave a field' },
] as const;

export type Action = typeof shortcuts[number]['action'];

export function actionFor(key: string): Action | undefined {
  const normalized = key.length === 1 ? key.toLowerCase() : key;
  return shortcuts.find(({ keys }) => keys.some((name) => name === normalized))?.action;
}

export function viewKey(
  key: string,
  shift: boolean,
  cols: number,
  rows: number,
  controls: KeyboardControls,
): boolean {
  const action = actionFor(key);
  return action !== undefined && moveView(action, shift, cols, rows, controls);
}

export function moveView(
  action: Action,
  shift: boolean,
  cols: number,
  rows: number,
  controls: KeyboardControls,
): boolean {
  const stepX = Math.max(1, Math.round(cols / (shift ? 4 : 16)));
  const stepY = Math.max(1, Math.round(rows / (shift ? 4 : 16)));
  switch (action) {
    case 'left':
      controls.pan(stepX, 0);
      return true;
    case 'right':
      controls.pan(-stepX, 0);
      return true;
    case 'up':
      controls.pan(0, stepY);
      return true;
    case 'down':
      controls.pan(0, -stepY);
      return true;
    case 'in':
      controls.zoom(1 / ZOOM_STEP, cols / 2, rows / 2);
      return true;
    case 'out':
      controls.zoom(ZOOM_STEP, cols / 2, rows / 2);
      return true;
    case 'reset':
      controls.resetView();
      return true;
    default:
      return false;
  }
}

export function attachKeyboard(
  target: HTMLElement,
  controls: KeyboardControls,
  getSize: () => { cols: number; rows: number },
  run?: (action: Action) => void,
): () => void {
  const abort = new AbortController();
  const handle = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const element = event.target;
    const action = actionFor(event.key);
    if (!action || !(element instanceof HTMLElement)) return;
    // Native modal dialogs handle Escape and restore focus to their opener.
    if (element.closest('dialog')) return;
    if (action === 'escape') {
      if (element !== document.body) element.blur();
      return;
    }
    if (element.isContentEditable || element.closest('input, textarea, select, [contenteditable]')) return;
    if (action === 'play' && element.closest('button, a')) return;
    const { cols, rows } = getSize();
    if (moveView(action, event.shiftKey, cols, rows, controls)) event.preventDefault();
    else if (run) {
      event.preventDefault();
      if (!event.repeat) run(action);
    }
  };
  target.addEventListener('keydown', handle, { signal: abort.signal });
  if (target.matches('main.grapher')) {
    document.addEventListener('keydown', (event) => {
      if (event.target === document.body) handle(event);
    }, { signal: abort.signal });
  }
  return () => abort.abort();
}
