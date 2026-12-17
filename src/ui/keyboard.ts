import type { ViewControls } from './pointer';

export interface KeyboardControls extends ViewControls {
  resetView(): void;
}

export const ZOOM_STEP = 1.25;

export function viewKey(
  key: string,
  shift: boolean,
  cols: number,
  rows: number,
  controls: KeyboardControls,
): boolean {
  const stepX = Math.max(1, Math.round(cols / (shift ? 4 : 16)));
  const stepY = Math.max(1, Math.round(rows / (shift ? 4 : 16)));
  switch (key) {
    case 'ArrowLeft':
      controls.pan(stepX, 0);
      return true;
    case 'ArrowRight':
      controls.pan(-stepX, 0);
      return true;
    case 'ArrowUp':
      controls.pan(0, stepY);
      return true;
    case 'ArrowDown':
      controls.pan(0, -stepY);
      return true;
    case '+':
    case '=':
      controls.zoom(1 / ZOOM_STEP, cols / 2, rows / 2);
      return true;
    case '-':
    case '_':
      controls.zoom(ZOOM_STEP, cols / 2, rows / 2);
      return true;
    case '0':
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
): () => void {
  const abort = new AbortController();
  target.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const { cols, rows } = getSize();
      if (viewKey(event.key, event.shiftKey, cols, rows, controls)) event.preventDefault();
    },
    { signal: abort.signal },
  );
  return () => abort.abort();
}
