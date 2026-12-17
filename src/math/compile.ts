import type { ExpressionError } from './lexer';
import { FORM_VARIABLES, parse, type Node, type Parsed } from './parser';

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

export interface ImplicitCurve extends CurveBase {
  readonly form: 'implicit';
  f(x: number, y: number, t: number): number;
  rows(xMin: number, dx: number, t: number): (y: number, out: Float64Array) => void;
}

export type Curve = ExplicitCurve | ParametricCurve | PolarCurve | ImplicitCurve;

export type CompileResult = { ok: true; curve: Curve } | { ok: false; error: ExpressionError };

export const DEFAULT_PARAM_VALUE = 1;

export function compileParsed(parsed: Parsed, source = ''): Curve {
  const variables = FORM_VARIABLES[parsed.form];
  const names = [...variables, ...parsed.params];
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
      if (slot >= 0) slots[slot + variables.length] = value;
    },
    getParam(name) {
      const slot = parsed.params.indexOf(name);
      return slot >= 0 ? slots[slot + variables.length] : undefined;
    },
  };
  if (parsed.form === 'explicit') return { ...base, form: 'explicit', y: bind(parsed.expr) };
  if (parsed.form === 'polar') return { ...base, form: 'polar', r: bind(parsed.expr) };
  if (parsed.form === 'implicit') {
    const evaluate = compileNode(parsed.expr, slotOf);
    const row = compileRow(parsed.expr, slotOf, slots);
    return {
      ...base,
      form: 'implicit',
      f(x, y, t) {
        slots[0] = x;
        slots[1] = y;
        slots[2] = t;
        return evaluate(slots);
      },
      rows(xMin, dx, t) {
        let first = true;
        return (y, out) => {
          slots[1] = y;
          slots[2] = t;
          row(xMin, dx, first, out);
          first = false;
        };
      },
    };
  }
  return { ...base, form: 'parametric', x: bind(parsed.x), y: bind(parsed.y) };
}

function hasVariable(node: Node, name?: string): boolean {
  if (node.type === 'var') return name === undefined || node.name === name;
  if (node.type === 'neg') return hasVariable(node.arg, name);
  if (node.type === 'bin') return hasVariable(node.left, name) || hasVariable(node.right, name);
  if (node.type === 'call') return node.args.some((arg) => hasVariable(arg, name));
  return false;
}

type RowEvaluator = (xMin: number, dx: number, first: boolean, out: Float64Array) => void;

// Evaluate y-only terms once per row and x-only terms once per frame. Mixed
// arithmetic runs in tight loops, without walking the closure tree per pixel.
function compileRow(node: Node, slotOf: (name: string) => number, slots: Float64Array): RowEvaluator {
  if (!hasVariable(node, 'x')) {
    const scalar = compileNode(node, slotOf);
    return (_x, _dx, _first, out) => out.fill(scalar(slots));
  }
  let buffer = new Float64Array(0);
  if (!hasVariable(node, 'y')) {
    const scalar = compileNode(node, slotOf);
    return (xMin, dx, first, out) => {
      if (first) {
        if (buffer.length !== out.length) buffer = new Float64Array(out.length);
        for (let i = 0; i < out.length; i++) {
          slots[0] = xMin + i * dx;
          buffer[i] = scalar(slots);
        }
      }
      out.set(buffer);
    };
  }
  if (node.type === 'bin') {
    const left = compileRow(node.left, slotOf, slots);
    const right = compileRow(node.right, slotOf, slots);
    return (xMin, dx, first, out) => {
      if (buffer.length !== out.length) buffer = new Float64Array(out.length);
      left(xMin, dx, first, out);
      right(xMin, dx, first, buffer);
      const n = out.length;
      switch (node.op) {
        case '+': for (let i = 0; i < n; i++) out[i] = out[i]! + buffer[i]!; break;
        case '-': for (let i = 0; i < n; i++) out[i] = out[i]! - buffer[i]!; break;
        case '*': for (let i = 0; i < n; i++) out[i] = out[i]! * buffer[i]!; break;
        case '/': for (let i = 0; i < n; i++) out[i] = out[i]! / buffer[i]!; break;
        case '^': for (let i = 0; i < n; i++) out[i] = Math.pow(out[i]!, buffer[i]!); break;
      }
    };
  }
  if (node.type === 'neg' || (node.type === 'call' && node.args.length === 1)) {
    const arg = compileRow(node.type === 'neg' ? node.arg : node.args[0]!, slotOf, slots);
    const apply = node.type === 'neg' ? (v: number) => -v : UNARY[node.fn]!;
    return (xMin, dx, first, out) => {
      arg(xMin, dx, first, out);
      for (let i = 0; i < out.length; i++) out[i] = apply(out[i]!);
    };
  }
  // Variadic min/max keep the scalar compiler's argument handling.
  const scalar = compileNode(node, slotOf);
  return (xMin, dx, _first, out) => {
    for (let i = 0; i < out.length; i++) {
      slots[0] = xMin + i * dx;
      out[i] = scalar(slots);
    }
  };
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
