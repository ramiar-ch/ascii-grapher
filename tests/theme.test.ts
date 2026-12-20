import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { contrast, parseHex, parseTheme, styleColor, swatches, theme, themes } from '../src/core/theme';
import { createGrapherScene, displayExpression, INITIAL_EXPRESSION } from '../src/scenes/grapher';

describe('theme', () => {
  it('measures WCAG contrast on both sides of the 4.5:1 threshold', () => {
    expect(contrast('#000000', '#FFFFFF')).toBe(21);
    expect(contrast('#FFFFFF', '#777777')).toBeCloseTo(4.478, 3);
    expect(contrast('#767676', '#FFFFFF')).toBeGreaterThan(4.5);
  });

  it.each(Object.values(themes))('keeps labels, UI text and eight distinct inks readable on $name', (palette) => {
    const inks = swatches.map((color) => palette[color]);
    expect(new Set(inks).size).toBe(8);
    for (const color of [palette.foreground, palette.label, ...inks]) {
      expect(contrast(color, palette.background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('offers exactly Paper, Terminal and Amber', () => {
    expect(Object.keys(themes)).toEqual(['paper', 'terminal', 'amber']);
  });

  it('recognises only supported names and opaque hex colours', () => {
    expect(parseTheme(' Terminal ')).toBe('terminal');
    expect(parseTheme('AMBER')).toBe('amber');
    for (const name of ['high-contrast', 'High-Contrast', 'High Contrast', '__proto__', 'constructor', 'unknown', '', null]) {
      expect(parseTheme(name)).toBeUndefined();
    }
    expect(parseHex('#5ab')).toBe('#55AABB');
    expect(parseHex(' af102e ')).toBe('#AF102E');
    for (const bad of ['#1234', '#aabbccdd', 'rgb(0,0,0)', '##abc', '#0GE', '']) {
      expect(parseHex(bad)).toBeUndefined();
    }
  });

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
  it('keeps curve inks independent of selection and renders grid text separately from dots', () => {
    const scene = createGrapherScene();
    const line = scene.state.add('y = 2');
    const circle = scene.state.add('x^2 + y^2 = 1');
    circle.color = '#123ABC';
    const grid = new Grid(120, 50);
    scene.init();
    for (const { id } of [line, circle]) {
      scene.state.select(id);
      grid.clear();
      scene.draw(grid);
      expect(grid.inks.filter((ink) => ink === 'accent').length).toBeGreaterThan(100);
      expect(grid.inks.filter((ink) => ink === '#123ABC').length).toBeGreaterThan(30);
      expect(grid.inks[grid.chars.indexOf('·')]).toBe('grid');
      const digits = grid.inks.filter((_, index) => /\d/.test(grid.chars[index]!));
      expect(digits.length).toBeGreaterThan(1);
      expect(new Set(digits)).toEqual(new Set(['label']));
    }
  });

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
