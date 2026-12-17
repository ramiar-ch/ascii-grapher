import { describe, expect, it } from 'vitest';
import { formatError, tokenize, type Token } from '../src/math/lexer';

function tokens(source: string): Token[] {
  const result = tokenize(source);
  if (!result.ok) throw new Error(formatError(result.error));
  return result.tokens;
}

const texts = (source: string) => tokens(source).map((token) => token.text);

describe('lexer', () => {
  it('reads numbers, including decimals with and without a leading digit', () => {
    expect(tokens('12 3.5 .25 4.').map((token) => token.value)).toEqual([12, 3.5, 0.25, 4]);
  });

  it('reads operators, brackets, commas and equals', () => {
    expect(tokens('+-*/^(),=').map((token) => token.type)).toEqual([
      'op', 'op', 'op', 'op', 'op', 'lparen', 'rparen', 'comma', 'equals',
    ]);
  });

  it('records 1-based columns', () => {
    expect(tokens('y = 2x').map((token) => token.column)).toEqual([1, 3, 5, 6]);
  });

  it('splits letter runs into known names and single letters', () => {
    expect(texts('2pix')).toEqual(['2', 'pi', 'x']);
    expect(texts('ab')).toEqual(['a', 'b']);
    expect(texts('xsin(x)')).toEqual(['x', 'sin', '(', 'x', ')']);
    expect(texts('ktheta')).toEqual(['k', 'theta']);
  });

  it('prefers the longest function name', () => {
    expect(texts('asin(x)')[0]).toBe('asin');
    expect(texts('sinh(x)')[0]).toBe('sinh');
    expect(texts('tanh(x)')[0]).toBe('tanh');
    expect(texts('acos(x)')[0]).toBe('acos');
  });

  it('accepts θ, π and typographic operators', () => {
    expect(texts('θ')).toEqual(['theta']);
    expect(texts('2π')).toEqual(['2', 'pi']);
    expect(texts('a·x − 1')).toEqual(['a', '*', 'x', '-', '1']);
  });

  it('reports an unknown character with its column', () => {
    const result = tokenize('2 + $');
    expect(result).toEqual({ ok: false, error: { message: "unexpected character '$'", column: 5 } });
  });

  it('reports an unknown function with its column', () => {
    const result = tokenize('1 + foo(x)');
    expect(result).toEqual({ ok: false, error: { message: "unknown function 'foo'", column: 5 } });
  });
});
