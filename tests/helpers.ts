import { compile, type Curve } from '../src/math/compile';
import { formatError } from '../src/math/lexer';

export function curveOf(source: string, params: Record<string, number> = {}): Curve {
  const result = compile(source);
  if (!result.ok) throw new Error(`${source}: ${formatError(result.error)}`);
  for (const [name, value] of Object.entries(params)) result.curve.setParam(name, value);
  return result.curve;
}

export function evaluate(
  source: string,
  x = 0,
  t = 0,
  params: Record<string, number> = {},
): number {
  const curve = curveOf(source, params);
  if (curve.form !== 'explicit') throw new Error(`${source}: expected an explicit expression`);
  return curve.y(x, t);
}

export function errorOf(source: string): { message: string; column: number; text: string } {
  const result = compile(source);
  if (result.ok) throw new Error(`${source}: expected an error`);
  return { ...result.error, text: formatError(result.error) };
}

export function samples(from: number, to: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
}
