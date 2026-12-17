import { describe, expect, it } from 'vitest';
import { parse, type Node, type Parsed } from '../src/math/parser';
import { errorOf } from './helpers';

function parsed(source: string): Parsed {
  const result = parse(source);
  if (!result.ok) throw new Error(`${source}: ${result.error.message}`);
  return result.value;
}

function show(node: Node): string {
  switch (node.type) {
    case 'num':
      return String(node.value);
    case 'var':
      return node.name;
    case 'neg':
      return `(-${show(node.arg)})`;
    case 'bin':
      return `(${show(node.left)}${node.op}${show(node.right)})`;
    case 'call':
      return `${node.fn}(${node.args.map(show).join(',')})`;
  }
}

function tree(source: string): string {
  const value = parsed(source);
  return value.form === 'parametric' ? `${show(value.x)} ; ${show(value.y)}` : show(value.expr);
}

describe('parser: precedence and associativity', () => {
  it('binds * and / tighter than + and -', () => {
    expect(tree('2+3*4')).toBe('(2+(3*4))');
    expect(tree('2*3+4')).toBe('((2*3)+4)');
    expect(tree('8-6/2')).toBe('(8-(6/2))');
  });

  it('makes + - * / left-associative', () => {
    expect(tree('1-2-3')).toBe('((1-2)-3)');
    expect(tree('8/4/2')).toBe('((8/4)/2)');
  });

  it('makes ^ right-associative', () => {
    expect(tree('2^3^2')).toBe('(2^(3^2))');
  });

  it('binds ^ tighter than unary minus', () => {
    expect(tree('-x^2')).toBe('(-(x^2))');
    expect(tree('2^-x')).toBe('(2^(-x))');
    expect(tree('-2^-x^2')).toBe('(-(2^(-(x^2))))');
  });

  it('handles unary plus and repeated signs', () => {
    expect(tree('+x')).toBe('x');
    expect(tree('--x')).toBe('(-(-x))');
    expect(tree('2*-x')).toBe('(2*(-x))');
  });

  it('respects parentheses', () => {
    expect(tree('(2+3)*4')).toBe('((2+3)*4)');
    expect(tree('(-x)^2')).toBe('((-x)^2)');
  });
});

describe('parser: implicit multiplication', () => {
  it('multiplies a number by a variable, function, constant or bracket', () => {
    expect(tree('2x')).toBe('(2*x)');
    expect(tree('3sin(x)')).toBe('(3*sin(x))');
    expect(tree('2pi')).toBe(`(2*${Math.PI})`);
    expect(tree('2(x+1)')).toBe('(2*(x+1))');
  });

  it('multiplies adjacent brackets, variables and calls', () => {
    expect(tree('(x+1)(x-1)')).toBe('((x+1)*(x-1))');
    expect(tree('ax')).toBe('(a*x)');
    expect(tree('x(x+1)')).toBe('(x*(x+1))');
    expect(tree('sin(x)cos(x)')).toBe('(sin(x)*cos(x))');
  });

  it('gives implicit multiplication the same precedence as *', () => {
    expect(tree('2x^2')).toBe('(2*(x^2))');
    expect(tree('1/2x')).toBe('((1/2)*x)');
    expect(tree('2x+1')).toBe('((2*x)+1)');
    expect(tree('-2x')).toBe(tree('-2*x'));
    expect(tree('2x/3a')).toBe(tree('2*x/3*a'));
  });

  it('does not treat a minus sign as implicit multiplication', () => {
    expect(tree('x -1')).toBe('(x-1)');
  });
});

describe('parser: forms', () => {
  it('recognises an explicit expression with and without "y ="', () => {
    expect(parsed('y = a*sin(b*x - t)').form).toBe('explicit');
    expect(parsed('sin(x)').form).toBe('explicit');
    expect(parsed('(x+1)(x-1)').form).toBe('explicit');
    expect(parsed('(x+1)').form).toBe('explicit');
  });

  it('recognises a parametric pair', () => {
    expect(parsed('(cos(3s), sin(2s + t))').form).toBe('parametric');
    expect(tree('(cos(3s), sin(2s + t))')).toBe('cos((3*s)) ; sin(((2*s)+t))');
  });

  it('recognises a polar expression', () => {
    expect(parsed('r = 1 + cos(theta)').form).toBe('polar');
    expect(parsed('r = cos(kθ)').form).toBe('polar');
  });
});

describe('parser: slider parameters', () => {
  it('detects a and b only in a*sin(b*x - t)', () => {
    expect(parsed('y = a*sin(b*x - t)').params).toEqual(['a', 'b']);
  });

  it('lists each parameter once, in order of first appearance', () => {
    expect(parsed('k*x + c*k + c').params).toEqual(['k', 'c']);
  });

  it('never treats reserved names or constants as parameters', () => {
    expect(parsed('y = x + t + pi + e').params).toEqual([]);
    expect(parsed('(s + t, e*s)').params).toEqual([]);
    expect(parsed('r = theta + t').params).toEqual([]);
  });

  it('finds parameters in every form', () => {
    expect(parsed('(sin(a*s + t), sin(b*s))').params).toEqual(['a', 'b']);
    expect(parsed('r = cos(k*theta)').params).toEqual(['k']);
  });
});

describe('parser: errors are positioned, readable and never thrown', () => {
  it('reports a missing closing bracket', () => {
    expect(errorOf('(x+1')).toMatchObject({ message: "missing ')'", column: 5 });
    expect(errorOf('sin(x')).toMatchObject({ message: "missing ')'", column: 6 });
    expect(errorOf('2*(x+(1-x)')).toMatchObject({ message: "missing ')'", column: 11 });
  });

  it('reports an extra closing bracket', () => {
    expect(errorOf('x+1)')).toMatchObject({ message: "unexpected ')'", column: 4 });
    expect(errorOf('sin(x)) + 1').text).toBe("unexpected ')' at column 7");
    expect(errorOf('()')).toMatchObject({ message: "unexpected ')'", column: 2 });
  });

  it('reports an unknown function', () => {
    expect(errorOf('foo(x)')).toMatchObject({ message: "unknown function 'foo'", column: 1 });
    expect(errorOf('2 + sec(x)').text).toBe("unknown function 'sec' at column 5");
  });

  it('reports a trailing operator', () => {
    expect(errorOf('2+')).toMatchObject({ message: "missing value after '+'", column: 2 });
    expect(errorOf('x * ')).toMatchObject({ message: "missing value after '*'", column: 3 });
    expect(errorOf('2^').text).toBe("missing value after '^' at column 2");
    expect(errorOf('y =')).toMatchObject({ message: "missing value after '='", column: 3 });
  });

  it('reports empty input', () => {
    expect(errorOf('')).toMatchObject({ message: 'expression is empty', column: 1 });
    expect(errorOf('   ')).toMatchObject({ message: 'expression is empty', column: 1 });
  });

  it('reports misplaced operators, numbers and commas', () => {
    expect(errorOf('2*/3')).toMatchObject({ message: "unexpected '/'", column: 3 });
    expect(errorOf('*2')).toMatchObject({ message: "unexpected '*'", column: 1 });
    expect(errorOf('x 2')).toMatchObject({ message: "unexpected number '2'", column: 3 });
    expect(errorOf('x, 2')).toMatchObject({ message: "unexpected ','", column: 2 });
  });

  it('reports a function used without brackets or with the wrong number of arguments', () => {
    expect(errorOf('sin x')).toMatchObject({ message: "expected '(' after 'sin'", column: 4 });
    expect(errorOf('sin(x, 2)')).toMatchObject({ message: "'sin' takes 1 argument", column: 1 });
    expect(errorOf('1 + min(x)')).toMatchObject({
      message: "'min' needs at least 2 arguments",
      column: 5,
    });
  });

  it('reports an unsupported left-hand side or stray "="', () => {
    expect(errorOf('x = 3')).toMatchObject({ message: "expected 'y' or 'r' before '='", column: 1 });
    expect(errorOf('y = x = 2')).toMatchObject({ message: "unexpected '='", column: 7 });
  });

  it('reports a reserved variable used in the wrong form', () => {
    expect(errorOf('y = s*x')).toMatchObject({
      message: "'s' cannot be used in an explicit expression",
      column: 5,
    });
    expect(errorOf('r = x')).toMatchObject({
      message: "'x' cannot be used in a polar expression",
      column: 5,
    });
    expect(errorOf('(x, s)')).toMatchObject({
      message: "'x' cannot be used in a parametric expression",
      column: 2,
    });
    expect(errorOf('y = y + 1')).toMatchObject({ column: 5 });
  });

  it('reports an unknown character', () => {
    expect(errorOf('2 # 3')).toMatchObject({ message: "unexpected character '#'", column: 3 });
  });

  it('never throws, whatever the input', () => {
    const inputs = ['(', ')', '((', '))', ',', '=', '^', '-', 'y', 'r =', '(,)', '(x,', '(x,)',
      'sin(', 'sin()', 'min(,)', '2..3', '.', 'x^', '^x', 'θθθ(', 'abc(x)', '1/0', '🙂'];
    for (const input of inputs) expect(() => parse(input)).not.toThrow();
  });
});
