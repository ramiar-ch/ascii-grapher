import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { theme } from '../src/core/theme';
import {
  createGrapherScene,
  displayExpression,
  GRAPHER_ID,
  INITIAL_EXPRESSION,
  isGrapherScene,
  type GrapherScene,
} from '../src/scenes/grapher';

function frame(scene: GrapherScene, t = 0, width = 120, height = 40): Grid {
  const grid = new Grid(width, height);
  grid.cellAspect = 2;
  scene.update(t, 0);
  scene.draw(grid);
  return grid;
}

function start(...sources: string[]): GrapherScene {
  const scene = createGrapherScene();
  for (const source of sources) scene.state.add(source);
  scene.init();
  return scene;
}

function styled(grid: Grid, style: string): number {
  let count = 0;
  for (let i = 0; i < grid.chars.length; i++) {
    if (grid.styles[i] === style && theme.ramp.includes(grid.chars[i] ?? ' ') && grid.chars[i] !== ' ') count++;
  }
  return count;
}

function axisColumn(grid: Grid): number {
  return grid.toString().split('\n')[grid.height - 1]!.indexOf('│');
}

describe('grapher scene', () => {
  it('keeps both grids intact when a second grapher draws during sampling', () => {
    const outer = start('y = sin(x)');
    const inner = start('r = 1 + cos(theta)');
    const expected = frame(outer);
    const expectedInner = frame(inner, 0, 48, 24);
    const curve = outer.state.selected?.curve;
    if (curve?.form !== 'explicit') throw new Error('Expected the sine curve');
    const sample = curve.y;
    let nested: Grid | undefined;
    curve.y = (x, t) => {
      if (!nested && x >= 0) nested = frame(inner, 0, 48, 24);
      return sample(x, t);
    };
    expect(frame(outer)).toEqual(expected);
    expect(nested).toEqual(expectedInner);
  });

  it('starts the standalone grapher with the travelling wave', () => {
    const scene = createGrapherScene();
    expect(scene.id).toBe(GRAPHER_ID);
    expect(isGrapherScene(scene)).toBe(true);
    if (!isGrapherScene(scene)) return;
    scene.init();
    expect(scene.state.expressions.map((expression) => expression.source)).toEqual([INITIAL_EXPRESSION]);
    expect(scene.state.sliders.map((slider) => slider.name)).toEqual(['a', 'b']);
  });

  it('plots and animates each example from the spec', () => {
    for (const source of ['y = a*sin(b*x - t)', '(cos(3s), sin(2s + t))', 'r = 1 + cos(theta - t)']) {
      const scene = start(source);
      expect(scene.state.expressions[0]!.error).toBeUndefined();
      expect(styled(frame(scene, 0), 'accent')).toBeGreaterThan(40);
      expect(frame(scene, 0).toString()).not.toBe(frame(scene, 0.7).toString());
    }
    const still = start('r = 1 + cos(theta)');
    expect(styled(frame(still, 0), 'accent')).toBeGreaterThan(40);
    expect(frame(still, 0).toString()).toBe(frame(still, 0.7).toString());
  });

  it('moves the curve when a slider changes or animates', () => {
    const scene = start('y = a*sin(b*x - t)');
    const before = frame(scene, 1).toString();
    scene.state.setSlider('a', { value: 2 });
    const taller = frame(scene, 1).toString();
    expect(taller).not.toBe(before);
    scene.state.setSlider('b', { animate: true });
    const grid = new Grid(120, 40);
    grid.cellAspect = 2;
    scene.update(1, 0.5);
    scene.draw(grid);
    expect(grid.toString()).not.toBe(taller);
  });

  it('keeps the last valid plot on screen while the input is broken', () => {
    const scene = start('y = a*sin(b*x - t)');
    const { id } = scene.state.expressions[0]!;
    const good = frame(scene, 2).toString();
    for (const broken of ['y = a*sin(b*x - t', 'y = foo(x)', 'y = 2+', '']) {
      scene.state.setSource(id, broken);
      expect(scene.state.expressions[0]!.error).toBeDefined();
      expect(frame(scene, 2).toString()).toBe(good);
    }
    expect(frame(scene, 2).toString()).not.toBe(frame(scene, 2.5).toString());
  });

  it('draws the selected expression in the accent and the others in the foreground', () => {
    const scene = start('y = sin(x)', '(2cos(s), 2sin(s))');
    const [first, second] = scene.state.expressions;
    const one = frame(scene);
    expect(styled(one, 'accent')).toBeGreaterThan(40);
    expect(styled(one, 'fg')).toBeGreaterThan(40);
    scene.state.select(second!.id);
    const two = frame(scene);
    expect(two.toString().split('\n').slice(0, 38)).toEqual(one.toString().split('\n').slice(0, 38));
    expect(two.styles).not.toEqual(one.styles);
    scene.state.remove(first!.id);
    expect(styled(frame(scene), 'fg')).toBe(0);
  });

  it('labels the selected expression on the canvas with θ', () => {
    expect(displayExpression('r = 1 + cos(theta - t)')).toBe('r = 1 + cos(θ − t)');
    const scene = start('r = 1 + cos(theta)');
    expect(frame(scene).toString().split('\n')[38]!.endsWith('r = 1 + cos(θ)  ')).toBe(true);
  });

  it('pans, zooms and resets the view', () => {
    const scene = start('y = x');
    const home = frame(scene);
    expect(axisColumn(home)).toBe(60);

    scene.pan(10, 0);
    expect(axisColumn(frame(scene))).toBe(70);
    scene.pan(0, 5);
    expect(frame(scene).toString().split('\n').findIndex((row) => row.startsWith('──'))).toBe(25);

    scene.resetView();
    expect(frame(scene).toString()).toBe(home.toString());

    scene.zoom(0.5, 60, 20);
    const zoomed = frame(scene);
    expect(axisColumn(zoomed)).toBe(60);
    expect(zoomed.toString()).not.toBe(home.toString());
    scene.zoom(2, 90, 20);
    expect(axisColumn(frame(scene))).toBe(75);

    scene.resetView();
    expect(frame(scene).toString()).toBe(home.toString());
  });

  it('draws only the axes when there are no expressions', () => {
    const scene = start('y = x');
    scene.state.remove(scene.state.expressions[0]!.id);
    const grid = frame(scene);
    expect(styled(grid, 'accent') + styled(grid, 'fg')).toBe(0);
    expect(axisColumn(grid)).toBe(60);
  });

  it('draws nothing on an empty grid and survives extreme zoom', () => {
    const scene = start('y = tan(x)', 'y = 1/x', 'r = 1/theta');
    expect(() => scene.draw(new Grid(0, 0))).not.toThrow();
    frame(scene);
    for (let i = 0; i < 60; i++) scene.zoom(0.5, 13, 7);
    expect(() => frame(scene)).not.toThrow();
    for (let i = 0; i < 120; i++) scene.zoom(2, 100, 30);
    expect(() => frame(scene)).not.toThrow();
  });
});
