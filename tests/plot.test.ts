import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { theme } from '../src/core/theme';
import {
  drawAxes,
  drawTickLabels,
  plotCurve,
  plotExplicit,
  plotParametric,
  plotPolar,
} from '../src/math/plot';
import { curveOf, samples } from './helpers';

const view = { xMin: -4, xMax: 4, yMin: -2, yMax: 2 };

function litRows(grid: Grid, col: number): number[] {
  const rows: number[] = [];
  for (let row = 0; row < grid.height; row++) {
    if (grid.get(col, row)?.char !== ' ') rows.push(row);
  }
  return rows;
}

function gridFor(width = 40, height = 11): Grid {
  const grid = new Grid(width, height);
  grid.cellAspect = 2;
  return grid;
}

describe('plotExplicit', () => {
  it('lights the middle row for y = 0', () => {
    const grid = gridFor();
    plotExplicit(grid, () => 0, view);
    for (let col = 0; col < grid.width; col++) expect(litRows(grid, col)).toEqual([5]);
  });

  it('lights the expected row for a constant', () => {
    const grid = gridFor(40, 20);
    plotExplicit(grid, () => 1.5, view);
    for (let col = 0; col < grid.width; col++) expect(litRows(grid, col)).toContain(2);
    expect(litRows(grid, 0).every((row) => row <= 3)).toBe(true);
  });

  it('lights the cell containing each point of y = x', () => {
    const grid = gridFor(40, 20);
    plotExplicit(grid, (x) => x / 2, view);
    for (let col = 0; col < grid.width; col++) {
      const x = view.xMin + ((col + 0.5) / grid.width) * (view.xMax - view.xMin);
      const row = Math.floor(((view.yMax - x / 2) / (view.yMax - view.yMin)) * grid.height);
      expect(litRows(grid, col)).toContain(row);
    }
    expect(grid.get(0, 0)?.char).toBe(' ');
    expect(grid.get(39, 19)?.char).toBe(' ');
  });

  it('draws only ramp characters, in the requested style', () => {
    const grid = gridFor();
    plotExplicit(grid, Math.sin, view, { style: 'grid' });
    let lit = 0;
    for (let row = 0; row < grid.height; row++) {
      for (let col = 0; col < grid.width; col++) {
        const cell = grid.get(col, row);
        if (!cell || cell.char === ' ') continue;
        lit++;
        expect(theme.ramp).toContain(cell.char);
        expect(cell.style).toBe('grid');
      }
    }
    expect(lit).toBeGreaterThan(grid.width);
  });

  it('keeps steep sections connected', () => {
    const grid = gridFor(40, 30);
    plotExplicit(grid, (x) => 1.9 * Math.sin(3 * x), view);
    for (let col = 1; col < grid.width; col++) {
      const here = litRows(grid, col);
      const before = litRows(grid, col - 1);
      expect(here.length).toBeGreaterThan(0);
      const gap = Math.max(here[0]! - before[before.length - 1]!, before[0]! - here[here.length - 1]!);
      expect(gap).toBeLessThanOrEqual(1);
    }
  });

  it('leaves gaps where the function is not finite', () => {
    const grid = gridFor();
    plotExplicit(grid, (x) => Math.sqrt(x), { xMin: -4, xMax: 4, yMin: -2, yMax: 2 });
    for (let col = 0; col < 18; col++) expect(litRows(grid, col)).toEqual([]);
    for (let col = 21; col < grid.width; col++) expect(litRows(grid, col).length).toBeGreaterThan(0);
  });

  it('draws nothing when the curve is outside the view', () => {
    const grid = gridFor();
    plotExplicit(grid, () => 100, view);
    expect(grid.toString().trim()).toBe('');
  });

  it('plots a compiled expression that moves with t', () => {
    const curve = curveOf('y = sin(x - t)');
    if (curve.form !== 'explicit') throw new Error('expected explicit');
    const frame = (t: number): string => {
      const grid = gridFor(60, 16);
      plotExplicit(grid, (x) => curve.y(x, t), { xMin: -Math.PI, xMax: Math.PI, yMin: -1.5, yMax: 1.5 });
      return grid.toString();
    };
    expect(frame(0)).not.toBe(frame(1));
    expect(frame(0)).toBe(frame(2 * Math.PI));
  });
});

const square = { xMin: -4, xMax: 4, yMin: -4, yMax: 4 };

function squareGrid(): Grid {
  return gridFor(80, 40);
}

function litColumns(grid: Grid, row: number): number[] {
  const cols: number[] = [];
  for (let col = 0; col < grid.width; col++) {
    if (grid.get(col, row)?.char !== ' ') cols.push(col);
  }
  return cols;
}

function litCells(grid: Grid): { col: number; row: number; x: number; y: number }[] {
  const cells = [];
  for (let row = 0; row < grid.height; row++) {
    for (const col of litColumns(grid, row)) {
      cells.push({ col, row, x: -4 + (col + 0.5) / 10, y: 4 - (row + 0.5) / 5 });
    }
  }
  return cells;
}

describe('parametric and polar curves', () => {
  it('draws the unit circle from (cos(s), sin(s))', () => {
    const grid = squareGrid();
    plotParametric(grid, Math.cos, Math.sin, [0, 2 * Math.PI], square);
    const cells = litCells(grid);
    expect(cells.length).toBeGreaterThan(40);
    for (const { x, y } of cells) expect(Math.abs(Math.hypot(x, y) - 1)).toBeLessThan(0.2);
    for (let k = 0; k < 64; k++) {
      const angle = (k / 64) * 2 * Math.PI + 0.01;
      const col = Math.floor((Math.cos(angle) + 4) * 10);
      const row = Math.floor((4 - Math.sin(angle)) * 5);
      expect(grid.get(col, row)?.char).not.toBe(' ');
    }
  });

  it('draws the same circle from r = 1', () => {
    const parametric = squareGrid();
    const polar = squareGrid();
    plotParametric(parametric, Math.cos, Math.sin, [0, 2 * Math.PI], square);
    plotPolar(polar, () => 1, [0, 2 * Math.PI], square);
    expect(polar.toString()).toBe(parametric.toString());
  });

  it('draws the cardioid r = 1 + cos(theta) with its cusp at the origin', () => {
    const curve = curveOf('r = 1 + cos(theta)');
    const grid = squareGrid();
    plotCurve(grid, curve, 0, square);
    const cells = litCells(grid);
    const path = samples(0, 2 * Math.PI, 2001).map((theta) => {
      const r = 1 + Math.cos(theta);
      return [r * Math.cos(theta), r * Math.sin(theta)] as const;
    });
    for (const { x, y } of cells) {
      const distance = Math.min(...path.map(([px, py]) => Math.hypot(x - px, y - py)));
      expect(distance).toBeLessThan(0.2);
    }
    expect(Math.max(...cells.map((cell) => cell.x))).toBeCloseTo(2, 0);
    expect(grid.get(59, 20)?.char ?? grid.get(60, 20)?.char).not.toBe(' ');
    expect(cells.some(({ x, y }) => Math.hypot(x, y) < 0.15)).toBe(true);
    expect(Math.min(...cells.map((cell) => cell.x))).toBeGreaterThan(-0.5);
  });

  it('draws only the requested part of the parameter range', () => {
    const grid = squareGrid();
    plotCurve(grid, curveOf('(cos(s), sin(s))'), 0, square, { range: [0, Math.PI] });
    const cells = litCells(grid);
    expect(cells.length).toBeGreaterThan(20);
    for (const { y } of cells) expect(y).toBeGreaterThan(-0.2);
  });

  it('plots the parametric example and moves it with t', () => {
    const curve = curveOf('(cos(3s), sin(2s + t))');
    const frame = (t: number): string => {
      const grid = squareGrid();
      plotCurve(grid, curve, t, square);
      return grid.toString();
    };
    expect(frame(0).trim()).not.toBe('');
    expect(frame(0)).not.toBe(frame(0.5));
  });

  it('keeps a long parametric curve connected', () => {
    const grid = squareGrid();
    plotParametric(grid, (s) => 3.5 * Math.cos(s), (s) => 3.5 * Math.sin(7 * s), [0, 2 * Math.PI], square);
    for (let row = 3; row < 37; row++) expect(litColumns(grid, row).length).toBeGreaterThan(0);
    for (let col = 6; col < 74; col++) expect(litRows(grid, col).length).toBeGreaterThan(0);
  });
});

describe('adaptive sampling and discontinuities', () => {
  it('keeps a very steep curve unbroken from top to bottom', () => {
    const grid = squareGrid();
    plotExplicit(grid, (x) => 20 * x ** 3, square);
    for (let row = 0; row < grid.height; row++) expect(litColumns(grid, row).length).toBeGreaterThan(0);
    expect(litRows(grid, 20)).toEqual([]);
    expect(litRows(grid, 60)).toEqual([]);
  });

  it('draws a near-vertical line as one unbroken stroke', () => {
    const grid = squareGrid();
    plotExplicit(grid, (x) => 1e5 * (x - 1.03), square);
    for (let row = 0; row < grid.height; row++) expect(litColumns(grid, row)).toContain(50);
  });

  it('does not bridge the asymptotes of tan(x)', () => {
    const grid = squareGrid();
    plotExplicit(grid, Math.tan, square);
    for (const col of [24, 55]) expect(litRows(grid, col)).toEqual([]);
    for (let row = 0; row < grid.height; row++) {
      const between = litColumns(grid, row).filter((col) => col > 24 && col < 55);
      expect(between.length).toBeGreaterThan(0);
    }
  });

  it('does not bridge the pole of 1/x', () => {
    const grid = squareGrid();
    plotExplicit(grid, (x) => 1 / x, square);
    for (const col of [38, 39, 40, 41]) expect(litRows(grid, col)).toEqual([]);
    expect(litRows(grid, 36).every((row) => row > 20)).toBe(true);
    expect(litRows(grid, 43).every((row) => row < 20)).toBe(true);
  });

  it('does not bridge the jumps of floor(x)', () => {
    const grid = squareGrid();
    plotExplicit(grid, Math.floor, square);
    for (const col of [49, 50]) {
      for (const row of litRows(grid, col)) expect(row < 16 || row > 18).toBe(true);
    }
    expect(litRows(grid, 45).some((row) => row >= 19 && row <= 20)).toBe(true);
    expect(litRows(grid, 55).some((row) => row >= 14 && row <= 15)).toBe(true);
  });

  it('draws up to the edge of the domain', () => {
    const grid = squareGrid();
    plotExplicit(grid, Math.sqrt, square);
    expect(litRows(grid, 38)).toEqual([]);
    expect(litRows(grid, 40)).toContain(19);
  });

  it('copes with sin(1/x) and with values that are never finite', () => {
    const grid = squareGrid();
    plotExplicit(grid, (x) => Math.sin(1 / x), square);
    expect(litCells(grid).length).toBeGreaterThan(grid.width);
    const empty = squareGrid();
    plotExplicit(empty, () => NaN, square);
    plotPolar(empty, () => Infinity, [0, 2 * Math.PI], square);
    expect(empty.toString().trim()).toBe('');
  });
});

describe('overlapping curves', () => {
  it('keeps the darkest character and takes the style of the curve drawn last', () => {
    const thick = gridFor();
    plotExplicit(thick, () => 0.03, view, { strokeWidth: 1.6 });
    const both = gridFor();
    plotExplicit(both, () => 0.03, view, { strokeWidth: 1.6 });
    plotExplicit(both, () => 0.03, view, { strokeWidth: 0.5, style: 'accent' });
    expect(both.toString()).toBe(thick.toString());
    for (let col = 0; col < both.width; col++) expect(both.get(col, 5)?.style).toBe('accent');
  });
});

describe('axes, gridlines and tick labels', () => {
  const offset = { xMin: -4.04, xMax: 3.96, yMin: -2.02, yMax: 1.98 };
  const framed = (): Grid => {
    const grid = gridFor(80, 20);
    drawAxes(grid, offset);
    return grid;
  };

  it('draws the axes through the origin in the foreground style', () => {
    const grid = framed();
    for (let col = 0; col < grid.width; col++) {
      expect(grid.get(col, 9)).toEqual({ char: col === 40 ? '┼' : '─', style: 'fg' });
    }
    for (let row = 0; row < grid.height; row++) {
      expect(grid.get(40, row)).toEqual({ char: row === 9 ? '┼' : '│', style: 'fg' });
    }
  });

  it('draws light gridlines at whole units', () => {
    const grid = framed();
    for (const col of [0, 10, 20, 30, 50, 60, 70]) {
      expect(grid.get(col, 2)).toEqual({ char: '·', style: 'grid' });
    }
    for (const row of [4, 14, 19]) expect(grid.get(33, row)).toEqual({ char: '·', style: 'grid' });
    expect(grid.get(33, 2)?.char).toBe(' ');
    expect(grid.get(45, 12)?.char).toBe(' ');
  });

  it('widens the gridline spacing when zoomed out', () => {
    const grid = gridFor(80, 20);
    drawAxes(grid, { xMin: -40.4, xMax: 39.6, yMin: -20.2, yMax: 19.8 });
    expect(grid.get(50, 2)?.char).toBe('·');
    expect(grid.get(45, 2)?.char).toBe(' ');
  });

  it('labels the gridlines in the grid style, leaving out zero', () => {
    const grid = framed();
    drawTickLabels(grid, offset);
    const rows = grid.toString().split('\n');
    expect(rows[10]?.slice(49, 52)).toBe(' 1 ');
    expect(grid.get(50, 10)).toEqual({ char: '1', style: 'grid' });
    expect(rows[10]?.slice(29, 31)).toBe('−1');
    expect(rows[10]?.slice(69, 71)).toBe(' 3');
    expect(grid.get(38, 4)).toEqual({ char: '1', style: 'grid' });
    expect(rows[14]?.slice(37, 39)).toBe('−1');
    expect(grid.get(40, 10)?.char).toBe('│');
    expect(rows[10]).not.toContain('0');
  });

  it('keeps labels on screen when an axis is out of view', () => {
    const grid = gridFor(80, 20);
    const away = { xMin: 10.04, xMax: 18.04, yMin: 5.02, yMax: 9.02 };
    drawAxes(grid, away);
    drawTickLabels(grid, away);
    const rows = grid.toString().split('\n');
    expect(rows[19]).toContain('12');
    expect(rows.some((row) => row.startsWith(' 8') || row.startsWith('·8'))).toBe(true);
  });

  it('never writes a label over a curve', () => {
    const grid = framed();
    plotExplicit(grid, () => -0.12, offset);
    const before = grid.toString().split('\n')[10];
    drawTickLabels(grid, offset);
    expect(grid.toString().split('\n')[10]).toBe(before);
  });
});
