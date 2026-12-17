import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { FrameDiff } from '../src/render/frame-diff';

function changes(diff: FrameDiff, grid: Grid): string[] {
  const out: string[] = [];
  diff.each(grid, (x, y, char, style) => out.push(`${x},${y},${char},${style}`));
  return out;
}

describe('FrameDiff', () => {
  it('repaints just the affected glyphs when a paused curve changes ink', () => {
    const diff = new FrameDiff();
    const grid = new Grid(2, 1);
    grid.set(0, 0, '*', 'accent', 'blue');
    grid.set(1, 0, '#', 'fg', 'teal');
    diff.begin(grid);
    changes(diff, grid);
    grid.set(0, 0, '*', 'accent', '#123ABC');
    expect(changes(diff, grid)).toEqual(['0,0,*,#123ABC']);
    expect(changes(diff, grid)).toEqual([]);
  });

  it('asks for a full repaint on the first frame and visits only inked cells', () => {
    const diff = new FrameDiff();
    const grid = new Grid(3, 2);
    grid.set(1, 0, '#', 'accent');
    grid.set(2, 1, '.', 'grid');
    expect(diff.begin(grid)).toBe(true);
    expect(changes(diff, grid)).toEqual(['1,0,#,accent', '2,1,.,grid']);
  });

  it('visits nothing when the frame is unchanged', () => {
    const diff = new FrameDiff();
    const grid = new Grid(3, 2);
    grid.set(1, 0, '#');
    diff.begin(grid);
    changes(diff, grid);
    expect(diff.begin(grid)).toBe(false);
    expect(changes(diff, grid)).toEqual([]);
  });

  it('visits cells whose character or style changed, including erased cells', () => {
    const diff = new FrameDiff();
    const grid = new Grid(3, 1);
    grid.text(0, 0, 'abc');
    diff.begin(grid);
    changes(diff, grid);

    grid.clear();
    grid.set(0, 0, 'a');
    grid.set(1, 0, 'b', 'accent');
    diff.begin(grid);
    expect(changes(diff, grid)).toEqual(['1,0,b,accent', '2,0, ,fg']);
  });

  it('ignores a style change on a blank cell', () => {
    const diff = new FrameDiff();
    const grid = new Grid(2, 1);
    diff.begin(grid);
    changes(diff, grid);
    grid.set(0, 0, ' ', 'accent');
    expect(changes(diff, grid)).toEqual([]);
  });

  it('starts over after invalidate or a change of grid shape', () => {
    const diff = new FrameDiff();
    const grid = new Grid(2, 2);
    grid.set(0, 0, '#');
    diff.begin(grid);
    changes(diff, grid);

    diff.invalidate();
    expect(diff.begin(grid)).toBe(true);
    expect(changes(diff, grid)).toEqual(['0,0,#,fg']);

    grid.resize(4, 1);
    grid.set(3, 0, '#');
    expect(diff.begin(grid)).toBe(true);
    expect(changes(diff, grid)).toEqual(['3,0,#,fg']);

    grid.resize(1, 4);
    grid.set(0, 3, '#');
    expect(diff.begin(grid)).toBe(true);
    expect(changes(diff, grid)).toEqual(['0,3,#,fg']);
  });
});
