import type { ExpressionError } from './lexer';
import { parse, type Node, type Parsed } from './parser';

export type Evaluator = (slots: Float64Array) => number;

const UNARY: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  sqrt: Math.sqrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
};

export function compileNode(node: Node, slotOf: (name: string) => number): Evaluator {
  switch (node.type) {
    case 'num': {
      const value = node.value;
      return () => value;
    }
    case 'var': {
      const slot = slotOf(node.name);
      return (v) => v[slot] as number;
    }
    case 'neg': {
      const arg = compileNode(node.arg, slotOf);
      return (v) => -arg(v);
    }
    case 'bin': {
      const a = compileNode(node.left, slotOf);
      const b = compileNode(node.right, slotOf);
      if (node.op === '+') return (v) => a(v) + b(v);
      if (node.op === '-') return (v) => a(v) - b(v);
      if (node.op === '*') return (v) => a(v) * b(v);
      if (node.op === '/') return (v) => a(v) / b(v);
      return (v) => Math.pow(a(v), b(v));
    }
    case 'call': {
      const args = node.args.map((arg) => compileNode(arg, slotOf));
      const fn = node.fn;
      if (fn === 'min' || fn === 'max') {
        const pick = fn === 'min' ? Math.min : Math.max;
        const [first, second] = args as [Evaluator, Evaluator];
        if (args.length === 2) return (v) => pick(first(v), second(v));
        return (v) => {
          let result = first(v);
          for (let i = 1; i < args.length; i++) result = pick(result, (args[i] as Evaluator)(v));
          return result;
        };
      }
      const apply = UNARY[fn];
      const arg = args[0];
      if (!apply || !arg) throw new Error(`cannot compile function '${fn}'`);
      return (v) => apply(arg(v));
    }
  }
}

interface CurveBase {
  readonly source: string;
  readonly params: readonly string[];
  setParam(name: string, value: number): void;
  getParam(name: string): number | undefined;
}

export interface ExplicitCurve extends CurveBase {
  readonly form: 'explicit';
  y(x: number, t: number): number;
}

export interface ParametricCurve extends CurveBase {
  readonly form: 'parametric';
  x(s: number, t: number): number;
  y(s: number, t: number): number;
}

export interface PolarCurve extends CurveBase {
  readonly form: 'polar';
  r(theta: number, t: number): number;
}

export type Curve = ExplicitCurve | ParametricCurve | PolarCurve;

export type CompileResult = { ok: true; curve: Curve } | { ok: false; error: ExpressionError };

export const DEFAULT_PARAM_VALUE = 1;

const INDEPENDENT = { explicit: 'x', parametric: 's', polar: 'theta' } as const;

export function compileParsed(parsed: Parsed, source = ''): Curve {
  const names = [INDEPENDENT[parsed.form], 't', ...parsed.params];
  const slots = new Float64Array(names.length).fill(DEFAULT_PARAM_VALUE);
  const slotOf = (name: string): number => {
    const slot = names.indexOf(name);
    if (slot < 0) throw new Error(`unbound variable '${name}'`);
    return slot;
  };
  const bind = (node: Node) => {
    const evaluate = compileNode(node, slotOf);
    return (u: number, t: number): number => {
      slots[0] = u;
      slots[1] = t;
      return evaluate(slots);
    };
  };
  const base: CurveBase = {
    source,
    params: parsed.params,
    setParam(name, value) {
      const slot = parsed.params.indexOf(name);
      if (slot >= 0) slots[slot + 2] = value;
    },
    getParam(name) {
      const slot = parsed.params.indexOf(name);
      return slot >= 0 ? slots[slot + 2] : undefined;
    },
  };
  if (parsed.form === 'explicit') return { ...base, form: 'explicit', y: bind(parsed.expr) };
  if (parsed.form === 'polar') return { ...base, form: 'polar', r: bind(parsed.expr) };
  return { ...base, form: 'parametric', x: bind(parsed.x), y: bind(parsed.y) };
}

function hasVariable(node: Node): boolean {
  if (node.type === 'var') return true;
  if (node.type === 'neg') return hasVariable(node.arg);
  if (node.type === 'bin') return hasVariable(node.left) || hasVariable(node.right);
  if (node.type === 'call') return node.args.some(hasVariable);
  return false;
}

export function evaluateConstant(source: string): number | undefined {
  if (source.includes('=')) return undefined;
  const parsed = parse(source);
  if (!parsed.ok || parsed.value.form !== 'explicit' || hasVariable(parsed.value.expr)) return undefined;
  const value = compileNode(parsed.value.expr, () => 0)(new Float64Array(1));
  return Number.isFinite(value) ? value : undefined;
}

export function compile(source: string): CompileResult {
  const parsed = parse(source);
  if (!parsed.ok) return parsed;
  return { ok: true, curve: compileParsed(parsed.value, source) };
}
