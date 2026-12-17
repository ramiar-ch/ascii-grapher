import { describe, expect, it } from 'vitest';
import { evaluateConstant } from '../src/math/compile';
import { GrapherState, SWEEP_SECONDS } from '../src/scenes/grapher/state';

function explicit(state: GrapherState, id: number, x: number, t = 0): number {
  const curve = state.expressions.find((expression) => expression.id === id)?.curve;
  if (curve?.form !== 'explicit') throw new Error('expected an explicit curve');
  return curve.y(x, t);
}

describe('expressions', () => {
  it('compiles each form and selects the first expression', () => {
    const state = new GrapherState();
    const a = state.add('y = a*sin(b*x - t)');
    const b = state.add('(cos(3s), sin(2s + t))');
    const c = state.add('r = 1 + cos(theta)');
    expect(state.expressions.map((expression) => expression.curve?.form)).toEqual(['explicit', 'parametric', 'polar']);
    expect(state.expressions.every((expression) => expression.error === undefined)).toBe(true);
    expect(state.selectedId).toBe(a.id);
    state.select(c.id);
    expect(state.selected).toBe(c);
    state.select(999);
    expect(state.selected).toBe(c);
    expect(b.range).toEqual([0, 2 * Math.PI]);
    expect(c.range).toEqual([0, 2 * Math.PI]);
  });

  it('keeps the last valid curve and reports a positioned error when an edit fails', () => {
    const state = new GrapherState();
    const { id } = state.add('y = 2x');
    for (const broken of ['y = 2x +', 'y = (2x', 'y = foo(x)', '', 'y = 2x)']) {
      expect(state.setSource(id, broken)).toBe(false);
      const expression = state.expressions[0]!;
      expect(expression.source).toBe(broken);
      expect(expression.error?.message).toBeTruthy();
      expect(expression.error?.column).toBeGreaterThanOrEqual(1);
      expect(expression.curve?.source).toBe('y = 2x');
      expect(explicit(state, id, 3)).toBe(6);
    }
    expect(state.setSource(id, 'y = 3x')).toBe(true);
    expect(state.expressions[0]!.error).toBeUndefined();
    expect(explicit(state, id, 3)).toBe(9);
  });

  it('adds a blank expression without an error', () => {
    const state = new GrapherState();
    const blank = state.add();
    expect(blank.curve).toBeUndefined();
    expect(blank.error).toBeUndefined();
  });

  it('moves the selection to a neighbour when the selected expression is removed', () => {
    const state = new GrapherState();
    const a = state.add('y = x');
    const b = state.add('y = 2x');
    const c = state.add('y = 3x');
    state.select(b.id);
    state.remove(b.id);
    expect(state.selectedId).toBe(c.id);
    state.remove(c.id);
    expect(state.selectedId).toBe(a.id);
    state.remove(a.id);
    expect(state.selectedId).toBeUndefined();
    expect(state.expressions).toEqual([]);
  });

  it('only accepts increasing, finite ranges', () => {
    const state = new GrapherState();
    const { id } = state.add('r = cos(k*theta)');
    expect(state.setRange(id, 0, Math.PI)).toBe(true);
    expect(state.setRange(id, 2, 1)).toBe(false);
    expect(state.setRange(id, 0, Infinity)).toBe(false);
    expect(state.setRange(id, NaN, 1)).toBe(false);
    expect(state.expressions[0]!.range).toEqual([0, Math.PI]);
  });
});

describe('sliders', () => {
  it('creates one per parameter with value 1 and range [−10, 10]', () => {
    const state = new GrapherState();
    state.add('y = a*sin(b*x - t)');
    expect(state.sliders.map((slider) => slider.name)).toEqual(['a', 'b']);
    for (const slider of state.sliders) {
      expect(slider).toMatchObject({ value: 1, min: -10, max: 10, step: 0.1, animate: false });
    }
  });

  it('shares a parameter between expressions and drives every curve', () => {
    const state = new GrapherState();
    const first = state.add('y = a*x');
    const second = state.add('y = a + k');
    expect(state.sliders.map((slider) => slider.name)).toEqual(['a', 'k']);
    expect(state.setSlider('a', { value: 3 })).toBe(true);
    expect(explicit(state, first.id, 2)).toBe(6);
    expect(explicit(state, second.id, 0)).toBe(4);
  });

  it('keeps values across edits, failed edits and a parameter coming back', () => {
    const state = new GrapherState();
    const { id } = state.add('y = a*sin(b*x)');
    state.setSlider('a', { value: 2.5 });
    state.setSlider('b', { value: 4, min: 0, max: 8 });
    state.setSource(id, 'y = a*sin(b*x) +');
    expect(state.sliders.map((slider) => slider.name)).toEqual(['a', 'b']);
    state.setSource(id, 'y = a*sin(b*x) + c');
    expect(state.sliders.map((slider) => [slider.name, slider.value])).toEqual([['a', 2.5], ['b', 4], ['c', 1]]);
    expect(explicit(state, id, 1)).toBeCloseTo(2.5 * Math.sin(4) + 1, 12);
    state.setSource(id, 'y = a*x');
    expect(state.sliders.map((slider) => slider.name)).toEqual(['a']);
    state.setSource(id, 'y = a*sin(b*x)');
    expect(state.sliders[1]).toMatchObject({ name: 'b', value: 4, min: 0, max: 8 });
    expect(explicit(state, id, 1)).toBeCloseTo(2.5 * Math.sin(4), 12);
  });

  it('removes sliders that no expression uses', () => {
    const state = new GrapherState();
    const first = state.add('y = a*x');
    state.add('y = k');
    state.remove(first.id);
    expect(state.sliders.map((slider) => slider.name)).toEqual(['k']);
  });

  it('edits min, max and step, clamps the value and rejects bad bounds', () => {
    const state = new GrapherState();
    state.add('y = a*x');
    expect(state.setSlider('a', { min: 2, max: 5, step: 0.5 })).toBe(true);
    expect(state.sliders[0]).toMatchObject({ value: 2, min: 2, max: 5, step: 0.5 });
    expect(state.setSlider('a', { value: 99 })).toBe(true);
    expect(state.sliders[0]!.value).toBe(5);
    expect(state.setSlider('a', { min: 6 })).toBe(false);
    expect(state.setSlider('a', { step: 0 })).toBe(false);
    expect(state.setSlider('a', { max: NaN })).toBe(false);
    expect(state.setSlider('z', { value: 1 })).toBe(false);
    expect(state.sliders[0]).toMatchObject({ value: 5, min: 2, max: 5, step: 0.5 });
  });

  it('sweeps an animated slider back and forth between its bounds', () => {
    const state = new GrapherState();
    const { id } = state.add('y = k');
    state.setSlider('k', { value: 0, min: 0, max: 4 });
    expect(state.advance(1)).toBe(false);
    expect(state.sliders[0]!.value).toBe(0);

    state.setSlider('k', { animate: true });
    expect(state.advance(SWEEP_SECONDS / 4)).toBe(true);
    expect(state.sliders[0]!.value).toBeCloseTo(1, 12);
    expect(explicit(state, id, 0)).toBeCloseTo(1, 12);
    state.advance(SWEEP_SECONDS);
    expect(state.sliders[0]!.value).toBeCloseTo(3, 12);
    expect(state.sliders[0]!.direction).toBe(-1);
    state.advance(SWEEP_SECONDS);
    expect(state.sliders[0]!.value).toBeCloseTo(1, 12);
    expect(state.sliders[0]!.direction).toBe(1);

    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < 2000; i++) {
      state.advance(0.016);
      low = Math.min(low, state.sliders[0]!.value);
      high = Math.max(high, state.sliders[0]!.value);
    }
    expect(low).toBeGreaterThanOrEqual(0);
    expect(high).toBeLessThanOrEqual(4);
    expect(low).toBeLessThan(0.05);
    expect(high).toBeGreaterThan(3.95);
  });
});

describe('constant fields', () => {
  it('evaluates numbers and constant expressions', () => {
    expect(evaluateConstant('2pi')).toBeCloseTo(2 * Math.PI, 12);
    expect(evaluateConstant('−10')).toBe(-10);
    expect(evaluateConstant(' 0.25 ')).toBe(0.25);
    expect(evaluateConstant('sqrt(2)/2')).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it('rejects variables, parameters, equations, errors and non-finite values', () => {
    for (const text of ['x', 'a', '2t', 'y = 2', '', '2 +', '1/0', '(1, 2)']) {
      expect(evaluateConstant(text)).toBeUndefined();
    }
  });
});
