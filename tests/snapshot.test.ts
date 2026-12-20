import { describe, expect, it } from 'vitest';
import { Grid } from '../src/core/grid';
import { createGrapherScene } from '../src/scenes/grapher';
import { deserializeGraph, graphHash, readGraphHash, serializeGraph } from '../src/scenes/grapher/snapshot';
import { GrapherState } from '../src/scenes/grapher/state';

// Independent of the current writer: later versions must still read v1.
const v1 = {
  version: 1,
  expressions: [{ source: 'x = a*y^2', color: 'blue', range: [0, 1] }],
  sliders: [{ name: 'a', value: 0.5, min: -2, max: 2, step: 0.1, animate: true, direction: -1 }],
  selected: 0,
  camera: { cx: 1, cy: 0, halfWidth: 4 },
  theme: 'amber',
  time: 3,
  playing: false,
};

// Version 2 drops the theme from the stored fields.
const v2: Record<string, unknown> = { ...v1, version: 2 };
delete v2.theme;

describe('versioned graphs', () => {
  it('reads an existing v1 graph, ignores its theme and continues its slider in the stored direction', () => {
    const graph = deserializeGraph(JSON.stringify(v1));
    expect(graph).toMatchObject({ time: 3, playing: false, camera: v1.camera });
    expect(graph.state.theme).toBe(new GrapherState().theme);
    const curve = graph.state.selected?.curve;
    if (curve?.form !== 'implicit') throw new Error('Expected a recompiled implicit curve');
    expect(curve.f(2, 2, 3)).toBe(0);
    graph.state.advance(0.5);
    expect(curve.f(2, 2, 3)).toBe(1);
  });

  it('accepts a v1 graph saved with the removed High Contrast theme', () => {
    const graph = deserializeGraph(JSON.stringify({ ...v1, theme: 'high-contrast' }));
    expect(graph.state.theme).toBe(new GrapherState().theme);
  });

  it('recreates all four forms, Unicode, colour choices, shared sliders, camera and the exact paused frame', () => {
    const original = createGrapherScene();
    const { state } = original;
    const removed = state.add('y = 2');
    state.add('y = a*sin(x − t)');
    state.add('x^2 + y^2 = a^2');
    const polar = state.add('r = cos(3θ)');
    const pair = state.add('(2cos(s), a*sin(s))');
    state.setRange(pair.id, -Math.PI, Math.PI);
    state.setRange(polar.id, -1, 1.25);
    polar.color = '#123ABC';
    state.remove(removed.id);
    state.select(polar.id);
    state.setSlider('a', { value: 2, min: 0, max: 5, step: 0.25, animate: true });
    const before = new Grid(140, 48);
    original.draw(before);
    original.pan(7, 5);
    original.zoom(0.7, 55, 25);
    original.update(2.75, 0);
    before.clear();
    original.draw(before);
    const json = serializeGraph(original, { time: 2.75, playing: false });
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed.version).toBe(2);
    expect(parsed).not.toHaveProperty('theme');
    const hash = graphHash(json);
    expect(hash).toMatch(/^#s=[A-Za-z0-9_-]+$/);
    const graph = readGraphHash(hash);
    expect(graph.state.expressions.map((item) => item.source)).toEqual(state.expressions.map((item) => item.source));
    expect(graph.state.selected).toMatchObject({ source: polar.source, range: polar.range, color: polar.color });
    expect(graph.state.expressions[3]?.range).toEqual(pair.range);
    expect(graph.state.sliders).toEqual(state.sliders);
    expect(graph.camera).toEqual(original.camera);
    expect(graph.state.theme).toBe(new GrapherState().theme);
    const restored = createGrapherScene();
    restored.init();
    restored.restore(graph.state, graph.camera);
    restored.update(graph.time, 0);
    const after = new Grid(140, 48);
    restored.draw(after);
    expect(after).toEqual(before);
  });

  it('distinguishes an axes-only graph from a blank row and retains an unfinished edit', () => {
    const scene = createGrapherScene();
    const roundTrip = () => deserializeGraph(serializeGraph(scene, { time: 0, playing: true })).state;
    expect(roundTrip().expressions).toEqual([]);
    const row = scene.state.add();
    expect(roundTrip().selected?.error).toBeUndefined();
    scene.state.setSource(row.id, 'y = k*x');
    scene.state.setSource(row.id, 'y = k*');
    expect(roundTrip().selected).toMatchObject({
      source: 'y = k*', error: { column: 6 }, curve: { source: 'y = k*x' },
    });
  });

  const invalidFields = [
    { version: 0 }, { version: 3 }, { selected: 1 }, { time: -1 }, { playing: 1 },
    { camera: { ...v1.camera, halfWidth: 0 } }, { camera: { ...v1.camera, cx: 1e100 } },
    { expressions: [{ ...v1.expressions[0], color: '#GGGGGG' }] },
    { expressions: [{ ...v1.expressions[0], range: [1, 0] }] },
    { expressions: [{ ...v1.expressions[0], source: 'y = sin(' }] },
    { expressions: [{ ...v1.expressions[0], source: 'x = a*\ny^2' }] },
    { sliders: [] }, { sliders: [{ ...v1.sliders[0], name: 'b' }] },
    { sliders: [{ ...v1.sliders[0], value: 20 }] }, { sliders: [{ ...v1.sliders[0], step: 0 }] },
    { sliders: [{ ...v1.sliders[0], animate: 'yes' }] }, { sliders: [{ ...v1.sliders[0], direction: 0 }] },
  ];

  it.each(invalidFields)('rejects invalid v1 snapshot fields: %j', (patch) => {
    expect(() => deserializeGraph(JSON.stringify({ ...v1, ...patch }))).toThrow();
  });

  it.each(invalidFields)('rejects invalid v2 snapshot fields: %j', (patch) => {
    expect(() => deserializeGraph(JSON.stringify({ ...v2, ...patch }))).toThrow();
  });

  it.each([{ theme: 'unknown' }, { theme: 'High Contrast' }, { theme: 2 }, { theme: null }])(
    'rejects a v1 theme outside the legacy set: %j',
    (patch) => expect(() => deserializeGraph(JSON.stringify({ ...v1, ...patch }))).toThrow(),
  );

  it.each(['#s=', '#s=***', '#s=AAA=', '#s=__8', '#s=MQ', '#s=e30', '#s=bnVsbA'])(
    'rejects a corrupt or incomplete link: %s', (hash) => expect(() => readGraphHash(hash)).toThrow(),
  );
});
