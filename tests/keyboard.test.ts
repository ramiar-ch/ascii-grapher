import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { createGrapherScene } from '../src/scenes/grapher';
import { viewKey, ZOOM_STEP, type KeyboardControls } from '../src/ui/keyboard';

function recorder(): { log: string[]; controls: KeyboardControls } {
  const log: string[] = [];
  return {
    log,
    controls: {
      pan: (dx, dy) => log.push(`pan ${dx} ${dy}`),
      zoom: (factor, x, y) => log.push(`zoom ${factor.toFixed(2)} ${x} ${y}`),
      resetView: () => log.push('reset'),
    },
  };
}

describe('grapher keyboard shortcuts', () => {
  it('pans with the arrow keys, further with shift', () => {
    const { log, controls } = recorder();
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) expect(viewKey(key, false, 160, 48, controls)).toBe(true);
    expect(log).toEqual(['pan 10 0', 'pan -10 0', 'pan 0 3', 'pan 0 -3']);
    log.length = 0;
    viewKey('ArrowRight', true, 160, 48, controls);
    viewKey('ArrowDown', true, 160, 48, controls);
    expect(log).toEqual(['pan -40 0', 'pan 0 -12']);
  });

  it('zooms about the centre with plus and minus and resets with 0', () => {
    const { log, controls } = recorder();
    for (const key of ['+', '=', '-', '_', '0']) expect(viewKey(key, false, 160, 48, controls)).toBe(true);
    const zoomIn = `zoom ${(1 / ZOOM_STEP).toFixed(2)} 80 24`;
    const zoomOut = `zoom ${ZOOM_STEP.toFixed(2)} 80 24`;
    expect(log).toEqual([zoomIn, zoomIn, zoomOut, zoomOut, 'reset']);
  });

  it('leaves every other key alone and always moves at least one cell', () => {
    const { log, controls } = recorder();
    for (const key of ['a', 'Tab', 'Enter', ' ', 'Escape', '1']) expect(viewKey(key, false, 160, 48, controls)).toBe(false);
    expect(log).toEqual([]);
    viewKey('ArrowLeft', false, 4, 4, controls);
    expect(log).toEqual(['pan 1 0']);
  });

  it('moves the grapher view the way the arrow points', () => {
    const scene = createGrapherScene();
    scene.init();
    const grid = new Grid(160, 48);
    const axisColumn = (): number => {
      grid.clear();
      scene.draw(grid);
      const counts = Array.from({ length: grid.width }, (_, x) => {
        let count = 0;
        for (let y = 0; y < grid.height; y++) if (grid.get(x, y)?.char === '│' || grid.get(x, y)?.char === '|') count++;
        return count;
      });
      return counts.indexOf(Math.max(...counts));
    };
    const before = axisColumn();
    viewKey('ArrowRight', false, grid.width, grid.height, scene);
    expect(axisColumn()).toBe(before - 10);
    viewKey('0', false, grid.width, grid.height, scene);
    expect(axisColumn()).toBe(before);
  });
});
