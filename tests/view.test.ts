import { describe, expect, it } from 'vitest';
import {
  cellToWorld,
  defaultCamera,
  formatTick,
  MAX_HALF_WIDTH,
  MIN_HALF_WIDTH,
  niceStep,
  pan,
  ticks,
  viewOf,
  worldToCell,
  zoom,
  type Camera,
} from '../src/math/view';

const viewport = { width: 200, height: 50, cellAspect: 2 };
const camera: Camera = { cx: 1, cy: -2, halfWidth: 10 };

describe('view window', () => {
  it('uses equal scales on both axes', () => {
    const view = viewOf(camera, viewport);
    expect(view.xMin).toBe(-9);
    expect(view.xMax).toBe(11);
    const perColumn = (view.xMax - view.xMin) / viewport.width;
    const perRow = (view.yMax - view.yMin) / viewport.height;
    expect(perRow).toBeCloseTo(perColumn * viewport.cellAspect, 12);
    expect((view.yMin + view.yMax) / 2).toBeCloseTo(-2, 12);
  });

  it('starts at ±2π, or ±π on narrow grids, centred on the origin', () => {
    expect(defaultCamera(viewport)).toEqual({ cx: 0, cy: 0, halfWidth: 2 * Math.PI });
    expect(defaultCamera({ ...viewport, width: 40 }).halfWidth).toBe(Math.PI);
  });

  it('converts between cells and graph coordinates both ways', () => {
    const view = viewOf(camera, viewport);
    expect(cellToWorld(view, viewport, 100, 25)).toEqual({ x: 1, y: -2 });
    for (const [x, y] of [[0, 0], [37.5, 12.25], [200, 50]] as const) {
      const world = cellToWorld(view, viewport, x, y);
      const cell = worldToCell(view, viewport, world.x, world.y);
      expect(cell.x).toBeCloseTo(x, 9);
      expect(cell.y).toBeCloseTo(y, 9);
    }
  });
});

describe('pan', () => {
  it('moves the graph with the pointer', () => {
    const before = viewOf(camera, viewport);
    const grabbed = cellToWorld(before, viewport, 60, 20);
    const moved = pan(camera, viewport, 15, -4);
    const after = cellToWorld(viewOf(moved, viewport), viewport, 75, 16);
    expect(after.x).toBeCloseTo(grabbed.x, 9);
    expect(after.y).toBeCloseTo(grabbed.y, 9);
    expect(moved.halfWidth).toBe(camera.halfWidth);
  });
});

describe('zoom', () => {
  it('keeps the point under the cursor fixed', () => {
    for (const factor of [0.5, 0.9, 1.25, 4]) {
      const anchor = cellToWorld(viewOf(camera, viewport), viewport, 150, 10);
      const zoomed = zoom(camera, viewport, factor, 150, 10);
      const after = cellToWorld(viewOf(zoomed, viewport), viewport, 150, 10);
      expect(zoomed.halfWidth).toBeCloseTo(camera.halfWidth * factor, 12);
      expect(after.x).toBeCloseTo(anchor.x, 9);
      expect(after.y).toBeCloseTo(anchor.y, 9);
    }
  });

  it('is limited at both ends and ignores bad factors', () => {
    expect(zoom(camera, viewport, 1e-12, 0, 0).halfWidth).toBe(MIN_HALF_WIDTH);
    expect(zoom(camera, viewport, 1e12, 0, 0).halfWidth).toBe(MAX_HALF_WIDTH);
    expect(zoom(camera, viewport, 0, 0, 0)).toBe(camera);
    expect(zoom(camera, viewport, NaN, 0, 0)).toBe(camera);
  });

  it('zooming in then out by the same factor returns to the start', () => {
    const back = zoom(zoom(camera, viewport, 0.4, 30, 40), viewport, 2.5, 30, 40);
    expect(back.cx).toBeCloseTo(camera.cx, 9);
    expect(back.cy).toBeCloseTo(camera.cy, 9);
    expect(back.halfWidth).toBeCloseTo(camera.halfWidth, 9);
  });
});

describe('gridline spacing', () => {
  it('rounds up to 1, 2 or 5 times a power of ten', () => {
    expect(niceStep(0.57)).toBe(1);
    expect(niceStep(1)).toBe(1);
    expect(niceStep(1.2)).toBe(2);
    expect(niceStep(2.01)).toBe(5);
    expect(niceStep(6)).toBe(10);
    expect(niceStep(0.03)).toBeCloseTo(0.05, 12);
    expect(niceStep(130)).toBe(200);
  });

  it('lists the multiples of the step inside the range', () => {
    expect(ticks(-2.5, 2.5, 1)).toEqual([-2, -1, 0, 1, 2]);
    expect(ticks(0.1, 0.9, 1)).toEqual([]);
    expect(ticks(-1, 1, 0.5)).toEqual([-1, -0.5, 0, 0.5, 1]);
  });

  it('skips ticks when a large camera offset exceeds safe integer spacing', () => {
    expect(ticks(1e15, 1e15 + 1, 0.01)).toEqual([]);
  });

  it('labels ticks with the decimals the step needs', () => {
    expect(formatTick(2, 1)).toBe('2');
    expect(formatTick(-1.5, 0.5)).toBe('−1.5');
    expect(formatTick(0.30000000000000004, 0.05)).toBe('0.30');
    expect(formatTick(-0, 1)).toBe('0');
    expect(formatTick(400, 200)).toBe('400');
  });
});
