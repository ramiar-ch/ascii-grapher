import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { styleColor, theme } from '../src/core/theme';
import { createGrapherScene, displayExpression, INITIAL_EXPRESSION } from '../src/scenes/grapher';

describe('theme', () => {
  it('maps each style to its colour token', () => {
    expect(styleColor('fg')).toBe(theme.colors.foreground);
    expect(styleColor('grid')).toBe(theme.colors.grid);
    expect(styleColor('accent')).toBe(theme.colors.accent ?? theme.colors.foreground);
  });

  it('uses only ramp characters for curves', () => {
    expect(theme.ramp).toBe(' .:-=+*#%@');
  });
});

describe('grapher scene', () => {
  it('draws the selected curve in the accent style and its label in the grid style', () => {
    const scene = createGrapherScene();
    scene.init();
    scene.update(0.5, 0.016);
    const grid = new Grid(80, 30);
    grid.cellAspect = 2;
    scene.draw(grid);
    let accented = 0;
    for (let y = 0; y < grid.height - 2; y++) {
      for (let x = 0; x < grid.width; x++) {
        const cell = grid.get(x, y);
        if (!cell || cell.char === ' ') continue;
        if (cell.style === 'accent') {
          accented++;
          expect(theme.ramp).toContain(cell.char);
        } else if (cell.style === 'fg') {
          expect('─│┼').toContain(cell.char);
        }
      }
    }
    expect(accented).toBeGreaterThan(grid.width);
    const label = displayExpression(INITIAL_EXPRESSION);
    const start = grid.width - label.length - 2;
    const row = grid.height - 2;
    expect(grid.toString().split('\n')[row]?.slice(start, start + label.length)).toBe(label);
    for (let x = start; x < start + label.length; x++) {
      if (grid.get(x, row)?.char !== ' ') expect(grid.get(x, row)?.style).toBe('grid');
    }
  });
});
