import type { Grid } from '../core/grid';
import { theme, type CurveColor, type Style } from '../core/theme';
import type { Curve, ImplicitCurve } from './compile';
import { MarchingSquares } from './marching-squares';
import { formatTick, niceStep, ticks, type View } from './view';

export type { View } from './view';

export interface PlotOptions {
  context?: PlotContext;
  style?: Style;
  color?: CurveColor;
  ramp?: string;
  strokeWidth?: number;
}

export type Range = readonly [number, number];

export const DEFAULT_RANGE: Range = [0, 2 * Math.PI];

const SAMPLES_PER_COLUMN = 4;
const SAMPLES_PER_TURN = 256;
const MIN_INTERVALS = 64;
const MAX_INTERVALS = 8192;
const SUBSAMPLES = 4;
const FULL = (1 << (SUBSAMPLES * SUBSAMPLES)) - 1;
const MAX_SEGMENT = 0.75;
const MIN_SEGMENT = 0.25;
const MAX_DEPTH = 8;
const BUDGET = 60000;
const LIMIT = 1e6;

const SNAP = 1e-9;
const GRIDLINE_COLUMNS = 10;
const GRIDLINE_ROWS = 5;
const GRIDLINE_CHAR = '·';
const AXIS = { horizontal: '─', vertical: '│', cross: '┼' };

function bitCount(mask: number): number {
  let count = 0;
  for (let m = mask; m !== 0; m &= m - 1) count++;
  return count;
}

const clamp = (v: number): number => (v < -LIMIT ? -LIMIT : v > LIMIT ? LIMIT : v);

class Coverage {
  private mask = new Uint16Array(0);
  private width = 0;
  private height = 0;
  private aspect = 2;
  private reach = 0.55;
  private colFrom = 0;
  private colTo = -1;
  private rowFrom = 0;
  private rowTo = -1;

  begin(grid: Grid, reach: number): void {
    const size = grid.width * grid.height;
    if (this.mask.length < size) this.mask = new Uint16Array(size);
    else if (this.colTo >= this.colFrom) this.mask.fill(0);
    this.width = grid.width;
    this.height = grid.height;
    this.aspect = grid.cellAspect;
    this.reach = reach;
    this.colFrom = grid.width;
    this.colTo = -1;
    this.rowFrom = grid.height;
    this.rowTo = -1;
  }

  stroke(x0: number, y0: number, x1: number, y1: number): void {
    const { mask, width, height, aspect, reach } = this;
    const ax = clamp(x0);
    const ay = clamp(y0);
    const bx = clamp(x1);
    const by = clamp(y1);
    const colFrom = Math.max(0, Math.floor(Math.min(ax, bx) - reach));
    const colTo = Math.min(width - 1, Math.floor(Math.max(ax, bx) + reach));
    const rowFrom = Math.max(0, Math.floor((Math.min(ay, by) - reach) / aspect));
    const rowTo = Math.min(height - 1, Math.floor((Math.max(ay, by) + reach) / aspect));
    if (colFrom > colTo || rowFrom > rowTo) return;
    if (colFrom < this.colFrom) this.colFrom = colFrom;
    if (colTo > this.colTo) this.colTo = colTo;
    if (rowFrom < this.rowFrom) this.rowFrom = rowFrom;
    if (rowTo > this.rowTo) this.rowTo = rowTo;
    const xLow = Math.min(ax, bx) - reach;
    const xHigh = Math.max(ax, bx) + reach;
    const yLow = Math.min(ay, by) - reach;
    const yHigh = Math.max(ay, by) + reach;
    const vx = bx - ax;
    const vy = by - ay;
    const lengthSq = vx * vx + vy * vy;
    const inverse = lengthSq > 0 ? 1 / lengthSq : 0;
    const reachSq = reach * reach;

    for (let row = rowFrom; row <= rowTo; row++) {
      for (let col = colFrom; col <= colTo; col++) {
        const i = row * width + col;
        let m = mask[i] as number;
        if (m === FULL) continue;
        for (let sy = 0; sy < SUBSAMPLES; sy++) {
          const qy = (row + (sy + 0.5) / SUBSAMPLES) * aspect;
          if (qy < yLow || qy > yHigh) continue;
          for (let sx = 0; sx < SUBSAMPLES; sx++) {
            const bit = 1 << (sy * SUBSAMPLES + sx);
            if (m & bit) continue;
            const qx = col + (sx + 0.5) / SUBSAMPLES;
            if (qx < xLow || qx > xHigh) continue;
            let k = ((qx - ax) * vx + (qy - ay) * vy) * inverse;
            k = k < 0 ? 0 : k > 1 ? 1 : k;
            const dx = qx - (ax + k * vx);
            const dy = qy - (ay + k * vy);
            if (dx * dx + dy * dy <= reachSq) m |= bit;
          }
        }
        mask[i] = m;
      }
    }
  }

  flush(grid: Grid, options: PlotOptions): void {
    const { style = 'fg', ramp = theme.ramp, color } = options;
    const { mask, width } = this;
    const top = ramp.length - 1;
    for (let row = this.rowFrom; row <= this.rowTo; row++) {
      for (let col = this.colFrom; col <= this.colTo; col++) {
        const m = mask[row * width + col] as number;
        if (m === 0) continue;
        mask[row * width + col] = 0;
        const level = Math.round((bitCount(m) / (SUBSAMPLES * SUBSAMPLES)) * top);
        if (level === 0) continue;
        const below = ramp.indexOf(grid.chars[row * width + col] ?? ' ');
        grid.set(col, row, ramp.charAt(Math.max(level, below)), style, color);
      }
    }
    this.colTo = -1;
    this.rowTo = -1;
  }
}

export class PlotContext {
  readonly coverage = new Coverage();
  readonly scratch = new Float64Array(2);
  readonly contours = new MarchingSquares();
}

type PointFn = (u: number, out: Float64Array) => void;

function trace(
  grid: Grid,
  point: PointFn,
  from: number,
  to: number,
  intervals: number,
  options: PlotOptions,
): void {
  const { width, height, cellAspect } = grid;
  if (width === 0 || height === 0 || !(intervals > 0)) return;
  const { coverage, scratch } = options.context ?? new PlotContext();
  const reach = (options.strokeWidth ?? 1.1) / 2;
  const margin = reach + 1;
  const right = width + margin;
  const bottom = height * cellAspect + margin;
  const maxSq = MAX_SEGMENT * MAX_SEGMENT;
  const minSq = MIN_SEGMENT * MIN_SEGMENT;
  let budget = BUDGET;
  coverage.begin(grid, reach);

  let joining = false;
  let sx = 0;
  let sy = 0;
  let ex = 0;
  let ey = 0;
  const emit = (ax: number, ay: number, bx: number, by: number): void => {
    if (joining && ax === ex && ay === ey) {
      const dx = bx - sx;
      const dy = by - sy;
      if (dx * dx + dy * dy > minSq) {
        coverage.stroke(sx, sy, ex, ey);
        sx = ax;
        sy = ay;
      }
    } else {
      if (joining) coverage.stroke(sx, sy, ex, ey);
      sx = ax;
      sy = ay;
      joining = true;
    }
    ex = bx;
    ey = by;
  };

  const side = (x: number, y: number): number =>
    (x < -margin ? 1 : x > right ? 2 : 0) | (y < -margin ? 4 : y > bottom ? 8 : 0);

  const refine = (
    ua: number, ax: number, ay: number,
    ub: number, bx: number, by: number,
    depth: number,
  ): void => {
    const aOk = ax === ax && ay === ay;
    const bOk = bx === bx && by === by;
    if (!aOk && !bOk) return;
    const deeper = depth < MAX_DEPTH && budget > 0;
    if (aOk && bOk) {
      if (side(ax, ay) & side(bx, by)) return;
      const dx = bx - ax;
      const dy = by - ay;
      const lengthSq = dx * dx + dy * dy;
      if (lengthSq <= maxSq) {
        emit(ax, ay, bx, by);
        return;
      }
      if (!deeper) {
        point((ua + ub) / 2, scratch);
        const offX = (scratch[0] as number) - (ax + bx) / 2;
        const offY = (scratch[1] as number) - (ay + by) / 2;
        if (offX * offX + offY * offY <= lengthSq / 16) emit(ax, ay, bx, by);
        return;
      }
    } else if (!deeper) {
      return;
    }
    const um = (ua + ub) / 2;
    point(um, scratch);
    budget--;
    const mx = scratch[0] as number;
    const my = scratch[1] as number;
    refine(ua, ax, ay, um, mx, my, depth + 1);
    refine(um, mx, my, ub, bx, by, depth + 1);
  };

  let ua = from;
  point(ua, scratch);
  let ax = scratch[0] as number;
  let ay = scratch[1] as number;
  for (let i = 1; i <= intervals; i++) {
    const ub = from + (i / intervals) * (to - from);
    point(ub, scratch);
    const bx = scratch[0] as number;
    const by = scratch[1] as number;
    refine(ua, ax, ay, ub, bx, by, 0);
    ua = ub;
    ax = bx;
    ay = by;
  }
  if (joining) coverage.stroke(sx, sy, ex, ey);
  coverage.flush(grid, options);
}

function projector(grid: Grid, view: View): (x: number, y: number, out: Float64Array) => void {
  const xScale = grid.width / (view.xMax - view.xMin);
  const yScale = (grid.height * grid.cellAspect) / (view.yMax - view.yMin);
  return (x, y, out) => {
    const px = (x - view.xMin) * xScale;
    const py = (view.yMax - y) * yScale;
    const ok = Number.isFinite(px) && Number.isFinite(py);
    out[0] = ok ? px : NaN;
    out[1] = ok ? py : NaN;
  };
}

function intervalsFor(range: Range): number {
  const turns = Math.abs(range[1] - range[0]) / (2 * Math.PI);
  const count = Math.ceil(turns * SAMPLES_PER_TURN);
  return Math.min(MAX_INTERVALS, Math.max(MIN_INTERVALS, Number.isFinite(count) ? count : 0));
}

export function plotExplicit(
  grid: Grid,
  f: (x: number) => number,
  view: View,
  options: PlotOptions = {},
): void {
  const project = projector(grid, view);
  trace(grid, (x, out) => project(x, f(x), out), view.xMin, view.xMax, grid.width * SAMPLES_PER_COLUMN, options);
}

export function plotParametric(
  grid: Grid,
  fx: (s: number) => number,
  fy: (s: number) => number,
  range: Range,
  view: View,
  options: PlotOptions = {},
): void {
  const project = projector(grid, view);
  trace(grid, (s, out) => project(fx(s), fy(s), out), range[0], range[1], intervalsFor(range), options);
}

export function plotPolar(
  grid: Grid,
  r: (theta: number) => number,
  range: Range,
  view: View,
  options: PlotOptions = {},
): void {
  const project = projector(grid, view);
  const point: PointFn = (theta, out) => {
    const radius = r(theta);
    project(radius * Math.cos(theta), radius * Math.sin(theta), out);
  };
  trace(grid, point, range[0], range[1], intervalsFor(range), options);
}

function plotImplicit(grid: Grid, curve: ImplicitCurve, t: number, view: View, options: PlotOptions): void {
  if (grid.width === 0 || grid.height === 0) return;
  const { coverage, contours } = options.context ?? new PlotContext();
  const cols = grid.width * SUBSAMPLES;
  const rows = grid.height * SUBSAMPLES;
  const dx = (view.xMax - view.xMin) / cols;
  const dy = (view.yMax - view.yMin) / rows;
  const aspect = grid.cellAspect / SUBSAMPLES;
  const sampleRow = curve.rows(view.xMin, dx, t);
  coverage.begin(grid, (options.strokeWidth ?? 1.1) / 2);
  contours.trace(
    cols, rows,
    (y, out) => sampleRow(view.yMax - y * dy, out),
    (x, y) => curve.f(view.xMin + x * dx, view.yMax - y * dy, t),
    (x0, y0, x1, y1) => coverage.stroke(x0 / SUBSAMPLES, y0 * aspect, x1 / SUBSAMPLES, y1 * aspect),
  );
  coverage.flush(grid, options);
}

export function plotCurve(
  grid: Grid,
  curve: Curve,
  t: number,
  view: View,
  options: PlotOptions & { range?: Range } = {},
): void {
  const range = options.range ?? DEFAULT_RANGE;
  if (curve.form === 'implicit') plotImplicit(grid, curve, t, view, options);
  else if (curve.form === 'explicit') plotExplicit(grid, (x) => curve.y(x, t), view, options);
  else if (curve.form === 'polar') plotPolar(grid, (theta) => curve.r(theta, t), range, view, options);
  else plotParametric(grid, (s) => curve.x(s, t), (s) => curve.y(s, t), range, view, options);
}

function frame(grid: Grid, view: View) {
  const { width, height } = grid;
  const perColumn = (view.xMax - view.xMin) / width;
  const perRow = (view.yMax - view.yMin) / height;
  const xStep = niceStep(GRIDLINE_COLUMNS * perColumn);
  const yStep = niceStep(GRIDLINE_ROWS * perRow);
  return {
    xStep,
    yStep,
    xs: ticks(view.xMin, view.xMax, xStep),
    ys: ticks(view.yMin, view.yMax, yStep),
    col: (x: number) => Math.floor((x - view.xMin) / perColumn + SNAP),
    row: (y: number) => Math.floor((view.yMax - y) / perRow + SNAP),
  };
}

export function drawAxes(grid: Grid, view: View): void {
  const { width, height } = grid;
  if (width === 0 || height === 0) return;
  const { xs, ys, col, row } = frame(grid, view);
  for (const x of xs) {
    const c = col(x);
    for (let r = 0; r < height; r++) grid.set(c, r, GRIDLINE_CHAR, 'grid');
  }
  for (const y of ys) {
    const r = row(y);
    for (let c = 0; c < width; c++) grid.set(c, r, GRIDLINE_CHAR, 'grid');
  }
  const axisRow = row(0);
  const axisCol = col(0);
  for (let c = 0; c < width; c++) grid.set(c, axisRow, AXIS.horizontal, 'fg');
  for (let r = 0; r < height; r++) grid.set(axisCol, r, AXIS.vertical, 'fg');
  grid.set(axisCol, axisRow, AXIS.cross, 'fg');
}

function label(grid: Grid, col: number, row: number, text: string): void {
  const chars = [...text];
  if (row < 0 || row >= grid.height || col < 0 || col + chars.length > grid.width) return;
  for (let i = 0; i < chars.length; i++) {
    const current = grid.chars[row * grid.width + col + i];
    if (current !== ' ' && current !== GRIDLINE_CHAR) return;
  }
  grid.text(col, row, text, 'grid');
}

export function drawTickLabels(grid: Grid, view: View): void {
  const { width, height } = grid;
  if (width === 0 || height === 0) return;
  const { xs, ys, xStep, yStep, col, row } = frame(grid, view);
  const axisRow = row(0);
  const axisCol = col(0);
  const labelRow = axisRow < 0 ? 0 : axisRow >= height - 1 ? height - 1 : axisRow + 1;
  for (const x of xs) {
    const text = formatTick(x, xStep);
    if (Number(text.replace('−', '-')) === 0) continue;
    label(grid, col(x) - Math.floor([...text].length / 2), labelRow, text);
  }
  for (const y of ys) {
    const text = formatTick(y, yStep);
    if (Number(text.replace('−', '-')) === 0) continue;
    const length = [...text].length;
    const start = axisCol < length + 1 ? 1 : axisCol >= width ? width - 1 - length : axisCol - 1 - length;
    label(grid, start, row(y), text);
  }
}

export function plotSampled(
  grid: Grid,
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  count: number,
  view: View,
  options: PlotOptions = {},
): void {
  if (count < 2) return;
  const project = projector(grid, view);
  const last = count - 1;
  const point: PointFn = (u, out) => {
    const nearest = Math.round(u);
    const i = Math.abs(u - nearest) < SNAP ? nearest : Math.floor(u);
    const f = u - i;
    const x = xs[i] as number;
    const y = ys[i] as number;
    if (i >= last || f < SNAP) project(x, y, out);
    else project(x + ((xs[i + 1] as number) - x) * f, y + ((ys[i + 1] as number) - y) * f, out);
  };
  trace(grid, point, 0, last, last, options);
}
