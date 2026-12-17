import { describe, expect, it } from 'vitest';
import { curveOf, errorOf, samples } from './helpers';

describe('curve forms are recognised and evaluated', () => {
  it('explicit: y = a*sin(b*x - t)', () => {
    const curve = curveOf('y = a*sin(b*x - t)', { a: 1.5, b: 2 });
    expect(curve.form).toBe('explicit');
    if (curve.form !== 'explicit') return;
    for (const x of samples(-6, 6, 61)) {
      for (const t of [0, 0.3, 2.5]) {
        expect(curve.y(x, t)).toBeCloseTo(1.5 * Math.sin(2 * x - t), 12);
      }
    }
  });

  it('parametric: (cos(3s), sin(2s + t))', () => {
    const curve = curveOf('(cos(3s), sin(2s + t))');
    expect(curve.form).toBe('parametric');
    if (curve.form !== 'parametric') return;
    for (const s of samples(0, 2 * Math.PI, 61)) {
      for (const t of [0, 0.3, 2.5]) {
        expect(curve.x(s, t)).toBeCloseTo(Math.cos(3 * s), 12);
        expect(curve.y(s, t)).toBeCloseTo(Math.sin(2 * s + t), 12);
      }
    }
  });

  it('polar: r = 1 + cos(theta)', () => {
    const curve = curveOf('r = 1 + cos(theta)');
    expect(curve.form).toBe('polar');
    if (curve.form !== 'polar') return;
    for (const theta of samples(0, 2 * Math.PI, 61)) {
      expect(curve.r(theta, 0)).toBeCloseTo(1 + Math.cos(theta), 12);
    }
  });

  it('polar with a parameter and θ: r = cos(kθ)', () => {
    const curve = curveOf('r = cos(kθ)', { k: 4 });
    if (curve.form !== 'polar') throw new Error('expected polar');
    expect(curve.params).toEqual(['k']);
    expect(curve.r(0.3, 0)).toBeCloseTo(Math.cos(1.2), 12);
  });

  it('parametric with parameters: (sin(a*s + t), sin(b*s))', () => {
    const curve = curveOf('(sin(a*s + t), sin(b*s))', { a: 3, b: 2 });
    if (curve.form !== 'parametric') throw new Error('expected parametric');
    expect(curve.x(0.5, 1)).toBeCloseTo(Math.sin(2.5), 12);
    expect(curve.y(0.5, 1)).toBeCloseTo(Math.sin(1), 12);
  });

  it('a bare expression is explicit', () => {
    const curve = curveOf('x^2');
    if (curve.form !== 'explicit') throw new Error('expected explicit');
    expect(curve.y(-3, 0)).toBe(9);
  });
});

describe('equation detection', () => {
  it.each([
    ['(min(s, 1), max(0, s))', 'parametric'],
    ['(max(x, 1))', 'explicit'],
    ['r = 1 + cos(θ)', 'polar'],
    ['y = x^2', 'explicit'],
    ['y = 3', 'explicit'],
    ['x = y^2', 'implicit'],
    ['x^2 = y', 'implicit'],
    ['y = x + y^2', 'implicit'],
    ['9 = x^2 + y^2', 'implicit'],
    ['(x + 1)(y - 1) = 2', 'implicit'],
    ['min(x, y) = 1', 'implicit'],
  ])('classifies %s as %s', (source, form) => {
    expect(curveOf(source).form).toBe(form);
  });

  it.each([
    ['x + y', 5], ['r = x + y', 5], ['a = 2', 1], ['x = y = 1', 7],
    ['x + y =', 7], ['= x + y', 1], ['(x = y)', 4], ['(s, s) = x + y', 8],
    ['x + s = y', 5], ['x + r = y', 5], ['x + theta = y', 5],
  ] as const)('rejects %s at column %i', (source, column) => {
    expect(errorOf(source).column).toBe(column);
  });

  it.each([
    ['x^2 + y^2 = 9', 1, 2, -4],
    ['sin(x*y) = 0.5', Math.PI, 0.5, 0.5],
    ['x^3 + y^3 = 3xy', 2, 1, 3],
    ['x = y^2 + 2y', 2, 3, -13],
  ] as const)('evaluates the signed residual of %s', (source, x, y, expected) => {
    const curve = curveOf(source);
    if (curve.form !== 'implicit') throw new Error('expected implicit');
    expect(curve.f(x, y, 0)).toBeCloseTo(expected, 12);
  });

  it('binds x, y and time separately from sliders on either side', () => {
    const curve = curveOf('b*x + y = a*t + b', { a: 2, b: 3 });
    if (curve.form !== 'implicit') throw new Error('expected implicit');
    expect(curve.params).toEqual(['b', 'a']);
    expect(curve.f(4, 5, 1)).toBe(12);
    curve.setParam('b', 4);
    expect(curve.f(4, 5, 2)).toBe(13);
    expect(curve.getParam('a')).toBe(2);
    expect(curve.getParam('b')).toBe(4);
  });
});
