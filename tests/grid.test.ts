import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { layoutGrid } from '../src/render/renderer';

describe('Grid', () => {
  it('starts blank at the requested size', () => {
    const grid = new Grid(4, 2);
    expect(grid.width).toBe(4);
    expect(grid.height).toBe(2);
    expect(grid.toString()).toBe('    \n    ');
  });

  it('sets and gets cells with a style', () => {
    const grid = new Grid(3, 3);
    grid.set(1, 2, '#', 'grid');
    expect(grid.get(1, 2)).toEqual({ char: '#', style: 'grid' });
    expect(grid.get(0, 0)).toEqual({ char: ' ', style: 'fg' });
  });

  it('ignores writes outside the grid and returns undefined for reads', () => {
    const grid = new Grid(2, 2);
    grid.set(-1, 0, 'x');
    grid.set(2, 0, 'x');
    grid.set(0, 2, 'x');
    expect(grid.toString()).toBe('  \n  ');
    expect(grid.get(5, 5)).toBeUndefined();
  });

  it('writes text and clips it at the edge', () => {
    const grid = new Grid(5, 1);
    grid.text(2, 0, 'wave', 'grid');
    expect(grid.toString()).toBe('  wav');
    expect(grid.get(4, 0)?.style).toBe('grid');
  });

  it('clears and resizes', () => {
    const grid = new Grid(2, 1);
    grid.set(0, 0, '@', 'accent');
    grid.clear();
    expect(grid.get(0, 0)).toEqual({ char: ' ', style: 'fg' });
    grid.set(0, 0, '@');
    grid.resize(3, 2);
    expect(grid.toString()).toBe('   \n   ');
  });
});

describe('layoutGrid', () => {
  it('fits the requested columns exactly across the width', () => {
    const layout = layoutGrid(1440, 900, 220, 0.6, 1.2);
    expect(layout.cols).toBe(220);
    expect(layout.cols * layout.cellWidth).toBeCloseTo(1440, 9);
    expect(layout.fontSize).toBeCloseTo(1440 / 220 / 0.6, 9);
  });

  it('fills the height with whole rows and centres the remainder', () => {
    const layout = layoutGrid(390, 844, 40, 0.6, 1.2);
    expect(layout.rows).toBe(Math.floor(844 / layout.cellHeight));
    expect(layout.rows * layout.cellHeight).toBeLessThanOrEqual(844);
    expect(layout.offsetY).toBe(Math.floor((844 - layout.rows * layout.cellHeight) / 2));
  });

  it('never returns an empty grid', () => {
    const layout = layoutGrid(1, 1, 0, 0.6, 1.2);
    expect(layout.cols).toBe(1);
    expect(layout.rows).toBe(1);
  });
});
