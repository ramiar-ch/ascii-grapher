import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { theme } from '../src/core/theme';
import { MarchingSquares } from '../src/math/marching-squares';
import { PlotContext, plotCurve } from '../src/math/plot';
import { curveOf } from './helpers';

const view = { xMin: -4, xMax: 4, yMin: -4, yMax: 4 };

function draw(source: string): Grid {
  const grid = new Grid(80, 40);
  plotCurve(grid, curveOf(source), 0, view, { style: 'accent' });
  return grid;
}

function lit(grid: Grid, x: number, y: number): boolean {
  return grid.get(Math.floor((4 + x) * 10), Math.floor((4 - y) * 5))?.style === 'accent';
}

describe('implicit fields', () => {
  it.each([
    'x^2 + y^2 = a^2 + sin(t)',
    'sin(x*y + t) = 0.5',
    'x^3 + y^3 = (a + t)*x*y',
    '-(x-y) / (x+y) = (x*y)^2',
    'min(x, y, t) = max(x*y, a)',
    'sqrt(x+y) = a',
  ])('matches scalar evaluation across rows, frames and resizes: %s', (source) => {
    const curve = curveOf(source);
    if (curve.form !== 'implicit') throw new Error('expected implicit');
    for (const t of [0, 1, 2]) {
      curve.setParam('a', t + 2);
      const row = curve.rows(-2 + t, 0.125, t);
      const out = new Float64Array(32 + t);
      for (const y of [-1, 0, 0.75, 2]) {
        row(y, out);
        for (let i = 0; i < out.length; i++) {
          expect(out[i]).toBe(curve.f(-2 + t + i * 0.125, y, t));
        }
      }
    }
  });

  it('draws a complete unfilled circle using only coverage characters', () => {
    const circle = draw('x^2 + y^2 = 9');
    for (let i = 0; i < 200; i++) {
      const angle = (i * Math.PI) / 100;
      expect(lit(circle, 3 * Math.cos(angle), 3 * Math.sin(angle))).toBe(true);
    }
    circle.chars.forEach((char, i) => {
      if (char === ' ') return;
      const x = (i % 80 + 0.5) / 10 - 4;
      const y = 4 - (Math.floor(i / 80) + 0.5) / 5;
      expect(Math.abs(Math.hypot(x, y) - 3)).toBeLessThan(0.2);
      expect(theme.ramp).toContain(char);
      expect(circle.styles[i]).toBe('accent');
    });
  });

  it('traces both arms of a sideways parabola and the branches of the example equations', () => {
    const parabola = draw('x = y^2');
    expect(lit(parabola, 1, 1)).toBe(true);
    expect(lit(parabola, 1, -1)).toBe(true);
    expect(lit(parabola, -1, 1)).toBe(false);
    const sine = draw('sin(x*y) = 0.5');
    for (const x of [-2, -1, 1, 2]) {
      expect(lit(sine, x, Math.PI / (6 * x))).toBe(true);
      expect(lit(sine, x, 5 * Math.PI / (6 * x))).toBe(true);
    }
    const cubic = draw('x^3 + y^3 = 3xy');
    expect(lit(cubic, 1.5, 1.5)).toBe(true);
    expect(lit(cubic, 6 / 7, -12 / 7)).toBe(true);
    expect(lit(cubic, -12 / 7, 6 / 7)).toBe(true);
  });

  it.each([
    ['1/(x - 0.113) = y', 'x', 0.113],
    ['1/x = y', 'x', 0],
    ['1/(y + 0.113) = x', 'y', -0.113],
    ['tan(x) = y', 'x', Math.PI / 2],
    ['tan(x) = y', 'x', -Math.PI / 2],
  ] as const)('leaves clear space at the pole of %s at %s = %f', (source, axis, pole) => {
    const grid = draw(source);
    expect(grid.styles.filter((style) => style === 'accent').length).toBeGreaterThan(40);
    for (let i = -3.9; i < 4; i += 0.05) {
      expect(axis === 'x' ? lit(grid, pole, i) : lit(grid, i, pole)).toBe(false);
    }
  });

  it('does not invent contours at jumps, non-finite samples or a constant zero field', () => {
    for (const source of ['floor(x + y) = 0.5', '1/(x + y) = 0', 'sqrt(-1) = x*y', 'x + y = x + y']) {
      expect(draw(source).toString().trim()).toBe('');
    }
  });

  it('updates the same contour after slider, time and viewport changes', () => {
    const curve = curveOf('x^2 + y^2 = a^2 + t');
    const context = new PlotContext();
    const grid = new Grid(80, 40);
    const render = (t: number) => {
      grid.clear();
      plotCurve(grid, curve, t, view, { context, style: 'accent' });
    };
    render(0);
    expect(lit(grid, 1, 0)).toBe(true);
    curve.setParam('a', 2);
    render(0);
    expect(lit(grid, 1, 0)).toBe(false);
    expect(lit(grid, 2, 0)).toBe(true);
    render(5);
    expect(grid.toString()).toBe(draw('x^2 + y^2 = 9').toString());
    grid.resize(0, 0);
    render(5);
    grid.resize(40, 20);
    render(5);
    expect(grid.get(35, 10)?.style).toBe('accent');
  });
});

describe('marching squares saddles', () => {
  it.each([
    [0.1, [[0, 3], [1, 2]]],
    [-0.1, [[0, 1], [2, 3]]],
    [0, [[0, 2], [1, 3]]],
  ] as const)('connects the correct edges of a saddle offset by %s', (offset, expected) => {
    const field = (x: number, y: number) => (x - 0.5) * (y - 0.5) - offset;
    const edge = (x: number, y: number) => y === 0 ? 0 : x === 1 ? 1 : y === 1 ? 2 : 3;
    const segments: number[][] = [];
    new MarchingSquares().trace(1, 1, (y, out) => out.set([field(0, y), field(1, y)]), field,
      (x0, y0, x1, y1) => segments.push([edge(x0, y0), edge(x1, y1)]));
    expect(segments).toEqual(expected);
  });
});
