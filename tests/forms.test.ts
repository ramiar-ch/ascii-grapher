import { describe, expect, it } from 'vitest';
import { curveOf, samples } from './helpers';

describe('the three forms are recognised and evaluated', () => {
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
