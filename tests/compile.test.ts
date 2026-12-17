import { describe, expect, it } from 'vitest';
import { FUNCTION_NAMES } from '../src/math/lexer';
import { compile } from '../src/math/compile';
import { curveOf, evaluate, samples } from './helpers';

describe('evaluator: precedence and associativity', () => {
  it('evaluates 2+3*4 as 14', () => {
    expect(evaluate('2+3*4')).toBe(14);
  });

  it('evaluates 2^3^2 as 512', () => {
    expect(evaluate('2^3^2')).toBe(512);
  });

  it('evaluates -x^2 at x = 3 as -9', () => {
    expect(evaluate('-x^2', 3)).toBe(-9);
    expect(evaluate('(-x)^2', 3)).toBe(9);
  });

  it('evaluates mixed arithmetic', () => {
    expect(evaluate('1-2-3')).toBe(-4);
    expect(evaluate('8/4/2')).toBe(1);
    expect(evaluate('(2+3)*4')).toBe(20);
    expect(evaluate('2^-1')).toBe(0.5);
    expect(evaluate('1.5 + .25')).toBe(1.75);
  });
});

describe('evaluator: implicit multiplication', () => {
  it('evaluates 2x', () => {
    expect(evaluate('2x', 3.5)).toBe(7);
  });

  it('evaluates 3sin(x)', () => {
    expect(evaluate('3sin(x)', 0.7)).toBeCloseTo(3 * Math.sin(0.7), 12);
  });

  it('evaluates (x+1)(x-1)', () => {
    expect(evaluate('(x+1)(x-1)', 4)).toBe(15);
  });

  it('evaluates 2pi', () => {
    expect(evaluate('2pi')).toBe(2 * Math.PI);
  });

  it('evaluates 2x^2 and 1/2x with the precedence of *', () => {
    expect(evaluate('2x^2', 3)).toBe(18);
    expect(evaluate('1/2x', 6)).toBe(3);
  });
});

describe('evaluator: identities across many sampled points', () => {
  it('sin(x)^2 + cos(x)^2 = 1 within 1e-9', () => {
    const curve = curveOf('sin(x)^2 + cos(x)^2');
    if (curve.form !== 'explicit') throw new Error('expected explicit');
    for (const x of samples(-50, 50, 2001)) expect(Math.abs(curve.y(x, 0) - 1)).toBeLessThan(1e-9);
  });

  it('exp(ln(x)) = x for x > 0 within 1e-9', () => {
    const curve = curveOf('exp(ln(x))');
    if (curve.form !== 'explicit') throw new Error('expected explicit');
    for (const x of samples(0.001, 100, 2001)) expect(Math.abs(curve.y(x, 0) - x)).toBeLessThan(1e-9);
  });

  it('cosh(x)^2 - sinh(x)^2 = 1 and tan(x) = sin(x)/cos(x)', () => {
    for (const x of samples(-3, 3, 301)) {
      expect(Math.abs(evaluate('cosh(x)^2 - sinh(x)^2', x) - 1)).toBeLessThan(1e-9);
      expect(Math.abs(evaluate('tan(x) - sin(x)/cos(x)', x / 3))).toBeLessThan(1e-9);
    }
  });
});

describe('evaluator: every function, constant and reserved variable', () => {
  const reference: Record<(typeof FUNCTION_NAMES)[number], [string, number, number]> = {
    sin: ['sin(x)', 0.6, Math.sin(0.6)],
    cos: ['cos(x)', 0.6, Math.cos(0.6)],
    tan: ['tan(x)', 0.6, Math.tan(0.6)],
    asin: ['asin(x)', 0.6, Math.asin(0.6)],
    acos: ['acos(x)', 0.6, Math.acos(0.6)],
    atan: ['atan(x)', 0.6, Math.atan(0.6)],
    sinh: ['sinh(x)', 0.6, Math.sinh(0.6)],
    cosh: ['cosh(x)', 0.6, Math.cosh(0.6)],
    tanh: ['tanh(x)', 0.6, Math.tanh(0.6)],
    exp: ['exp(x)', 0.6, Math.exp(0.6)],
    ln: ['ln(x)', 5, Math.log(5)],
    log: ['log(x)', 1000, 3],
    sqrt: ['sqrt(x)', 49, 7],
    abs: ['abs(x)', -2.5, 2.5],
    floor: ['floor(x)', -2.5, -3],
    ceil: ['ceil(x)', -2.5, -2],
    min: ['min(x, 2)', 3, 2],
    max: ['max(x, 2)', 3, 3],
  };

  for (const name of FUNCTION_NAMES) {
    it(`evaluates ${name}`, () => {
      const [source, x, expected] = reference[name];
      expect(evaluate(source, x)).toBeCloseTo(expected, 12);
    });
  }

  it('evaluates min and max with more than two arguments', () => {
    expect(evaluate('min(3, x, 2, 5)', 1)).toBe(1);
    expect(evaluate('max(3, x, 2, 5)', 1)).toBe(5);
  });

  it('nests functions', () => {
    expect(evaluate('sqrt(abs(-16)) + floor(exp(1))')).toBe(6);
  });

  it('knows pi and e', () => {
    expect(evaluate('pi')).toBe(Math.PI);
    expect(evaluate('π')).toBe(Math.PI);
    expect(evaluate('e')).toBe(Math.E);
    expect(evaluate('ln(e^2)')).toBeCloseTo(2, 12);
    expect(evaluate('cos(pi)')).toBeCloseTo(-1, 12);
  });

  it('binds x and t in an explicit expression', () => {
    expect(evaluate('y = x - t', 5, 2)).toBe(3);
    expect(evaluate('y = sin(x - t)', 2, 0.5)).toBeCloseTo(Math.sin(1.5), 12);
  });

  it('binds s and t in a parametric pair', () => {
    const curve = curveOf('(s + t, s*t)');
    if (curve.form !== 'parametric') throw new Error('expected parametric');
    expect(curve.x(3, 2)).toBe(5);
    expect(curve.y(3, 2)).toBe(6);
  });

  it('binds theta, r and t in a polar expression', () => {
    const curve = curveOf('r = theta + 2t');
    if (curve.form !== 'polar') throw new Error('expected polar');
    expect(curve.r(1, 3)).toBe(7);
  });

  it('returns NaN or Infinity instead of throwing outside a domain', () => {
    expect(evaluate('sqrt(x)', -1)).toBeNaN();
    expect(evaluate('ln(x)', -1)).toBeNaN();
    expect(evaluate('1/x', 0)).toBe(Infinity);
  });
});

describe('evaluator: slider parameters', () => {
  it('defaults every parameter to 1', () => {
    expect(evaluate('a*x + b', 3)).toBe(4);
  });

  it('uses values set on the curve', () => {
    expect(evaluate('a*x + b', 3, 0, { a: 2, b: -1 })).toBe(5);
    const curve = curveOf('y = a*sin(b*x - t)', { a: 2, b: 3 });
    if (curve.form !== 'explicit') throw new Error('expected explicit');
    expect(curve.params).toEqual(['a', 'b']);
    expect(curve.getParam('a')).toBe(2);
    expect(curve.y(0.4, 0.2)).toBeCloseTo(2 * Math.sin(3 * 0.4 - 0.2), 12);
  });

  it('ignores a value set for a name that is not a parameter', () => {
    const curve = curveOf('a*x');
    curve.setParam('x', 99);
    curve.setParam('q', 99);
    if (curve.form !== 'explicit') throw new Error('expected explicit');
    expect(curve.y(2, 0)).toBe(2);
  });
});

describe('compile', () => {
  it('returns the error instead of throwing', () => {
    const result = compile('2+');
    expect(result.ok).toBe(false);
  });

  it('keeps the source on the curve', () => {
    expect(curveOf('y = sin(x - t)').source).toBe('y = sin(x - t)');
  });
});
