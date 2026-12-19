import { cellAt, type GridLayout } from '../render/renderer';

export interface ViewControls {
  pan(dxCells: number, dyCells: number): void;
  zoom(factor: number, cellX: number, cellY: number): void;
}

const WHEEL_ZOOM = 0.0015;
const PINCH_WHEEL_ZOOM = 0.01;
const LINE_PIXELS = 16;

export function attachPointer(
  target: HTMLElement,
  controls: ViewControls,
  getLayout: () => GridLayout,
  active: () => boolean = () => true,
): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  const abort = new AbortController();
  const { signal } = abort;

  const cell = (clientX: number, clientY: number) => {
    const rect = target.getBoundingClientRect();
    return cellAt(getLayout(), clientX - rect.left, clientY - rect.top);
  };

  const gesture = () => {
    const points = [...pointers.values()];
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    const [a, b] = points;
    return { x, y, spread: a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 };
  };

  const release = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) target.classList.remove('dragging');
  };

  target.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      // Track touch contacts for pinch, but keep single-finger scrolling
      // native until a completed tap activates the embedded graph.
      if (!active()) {
        if (event.pointerType === 'touch') pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        return;
      }
      // Touch drags do not produce a click to move focus out of the editor.
      if (pointers.size === 0) target.focus({ preventScroll: true });
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      target.setPointerCapture(event.pointerId);
      target.classList.add('dragging');
    },
    { signal },
  );

  target.addEventListener(
    'pointermove',
    (event) => {
      const point = pointers.get(event.pointerId);
      if (!point) return;
      const before = gesture();
      point.x = event.clientX;
      point.y = event.clientY;
      if (!active() && pointers.size < 2) return;
      const after = gesture();
      const layout = getLayout();
      controls.pan((after.x - before.x) / layout.cellWidth, (after.y - before.y) / layout.cellHeight);
      if (before.spread > 0 && after.spread > 0) {
        const at = cell(after.x, after.y);
        controls.zoom(before.spread / after.spread, at.x, at.y);
      }
    },
    { signal },
  );

  target.addEventListener('pointerup', release, { signal });
  target.addEventListener('pointercancel', release, { signal });
  target.addEventListener('lostpointercapture', release, { signal });

  target.addEventListener(
    'wheel',
    (event) => {
      if (!active()) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PIXELS : 1);
      const at = cell(event.clientX, event.clientY);
      controls.zoom(Math.exp(delta * (event.ctrlKey ? PINCH_WHEEL_ZOOM : WHEEL_ZOOM)), at.x, at.y);
    },
    { signal, passive: false },
  );

  let lastScale = 1;
  const onGesture = (event: Event): void => {
    event.preventDefault();
    const { scale, clientX, clientY } = event as Event & { scale: number; clientX: number; clientY: number };
    if (event.type === 'gesturechange' && scale > 0 && pointers.size < 2) {
      const at = cell(clientX, clientY);
      controls.zoom(lastScale / scale, at.x, at.y);
    }
    lastScale = event.type === 'gesturestart' || !(scale > 0) ? 1 : scale;
  };
  target.addEventListener('gesturestart', onGesture, { signal });
  target.addEventListener('gesturechange', onGesture, { signal });

  return () => abort.abort();
}
