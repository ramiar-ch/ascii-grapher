export interface View {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface Viewport {
  width: number;
  height: number;
  cellAspect: number;
}

export interface Camera {
  cx: number;
  cy: number;
  halfWidth: number;
}

export const MIN_HALF_WIDTH = 1e-4;
export const MAX_HALF_WIDTH = 1e6;

const NARROW_COLUMNS = 100;

export function defaultCamera(viewport: Viewport): Camera {
  return { cx: 0, cy: 0, halfWidth: viewport.width < NARROW_COLUMNS ? Math.PI : 2 * Math.PI };
}

export function unitsPerColumn(camera: Camera, viewport: Viewport): number {
  return (2 * camera.halfWidth) / Math.max(1, viewport.width);
}

export function viewOf(camera: Camera, viewport: Viewport): View {
  const halfHeight = (unitsPerColumn(camera, viewport) * viewport.height * viewport.cellAspect) / 2;
  return {
    xMin: camera.cx - camera.halfWidth,
    xMax: camera.cx + camera.halfWidth,
    yMin: camera.cy - halfHeight,
    yMax: camera.cy + halfHeight,
  };
}

export function cellToWorld(
  view: View,
  viewport: Viewport,
  cellX: number,
  cellY: number,
): { x: number; y: number } {
  return {
    x: view.xMin + (cellX / viewport.width) * (view.xMax - view.xMin),
    y: view.yMax - (cellY / viewport.height) * (view.yMax - view.yMin),
  };
}

export function worldToCell(
  view: View,
  viewport: Viewport,
  x: number,
  y: number,
): { x: number; y: number } {
  return {
    x: ((x - view.xMin) / (view.xMax - view.xMin)) * viewport.width,
    y: ((view.yMax - y) / (view.yMax - view.yMin)) * viewport.height,
  };
}

export function pan(camera: Camera, viewport: Viewport, dxCells: number, dyCells: number): Camera {
  const unit = unitsPerColumn(camera, viewport);
  return {
    ...camera,
    cx: camera.cx - dxCells * unit,
    cy: camera.cy + dyCells * unit * viewport.cellAspect,
  };
}

export function zoom(
  camera: Camera,
  viewport: Viewport,
  factor: number,
  cellX: number,
  cellY: number,
): Camera {
  if (!(factor > 0) || !Number.isFinite(factor)) return camera;
  const halfWidth = Math.min(MAX_HALF_WIDTH, Math.max(MIN_HALF_WIDTH, camera.halfWidth * factor));
  const anchor = cellToWorld(viewOf(camera, viewport), viewport, cellX, cellY);
  const k = halfWidth / camera.halfWidth;
  return {
    cx: anchor.x - (anchor.x - camera.cx) * k,
    cy: anchor.y - (anchor.y - camera.cy) * k,
    halfWidth,
  };
}

export function niceStep(minimum: number): number {
  if (!(minimum > 0) || !Number.isFinite(minimum)) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(minimum)));
  for (const m of [1, 2, 5]) {
    if (m * power >= minimum * (1 - 1e-12)) return m * power;
  }
  return 10 * power;
}

export function ticks(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  if (!(step > 0) || !(max >= min)) return out;
  const first = Math.ceil(min / step - 1e-9);
  const last = Math.floor(max / step + 1e-9);
  // At extreme camera offsets, incrementing a tick index can stop advancing.
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last - first > 1000) return out;
  for (let k = first; k <= last; k++) out.push(k * step);
  return out;
}

export function formatTick(value: number, step: number): string {
  const decimals = Math.min(12, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
  const text = value.toFixed(decimals);
  return (Number(text) === 0 ? (0).toFixed(decimals) : text).replace('-', '−');
}

export function fitCamera(window: View, viewport: Viewport): Camera {
  const halfWidth = (window.xMax - window.xMin) / 2;
  const halfHeight = (window.yMax - window.yMin) / 2;
  const ratio = Math.max(1, viewport.width) / Math.max(1, viewport.height * viewport.cellAspect);
  return {
    cx: (window.xMin + window.xMax) / 2,
    cy: (window.yMin + window.yMax) / 2,
    halfWidth: Math.max(halfWidth, halfHeight * ratio),
  };
}
