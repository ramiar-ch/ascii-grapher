export interface ExpressionError {
  message: string;
  column: number;
}

export function formatError(error: ExpressionError): string {
  return `${error.message} at column ${error.column}`;
}

export type TokenType = 'number' | 'name' | 'op' | 'lparen' | 'rparen' | 'comma' | 'equals';

export interface Token {
  type: TokenType;
  text: string;
  value: number;
  column: number;
}

export type LexResult = { ok: true; tokens: Token[] } | { ok: false; error: ExpressionError };

export const FUNCTION_NAMES = [
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh',
  'exp', 'ln', 'log', 'sqrt', 'abs', 'floor', 'ceil', 'min', 'max',
] as const;

export const CONSTANT_NAMES = ['pi', 'e'] as const;
export const RESERVED_VARIABLES = ['x', 'y', 's', 'r', 'theta', 't'] as const;

const LONG_NAMES = [...FUNCTION_NAMES, 'theta', 'pi'].sort((a, b) => b.length - a.length);
const FUNCTIONS = new Set<string>(FUNCTION_NAMES);
const OPERATOR_ALIASES: Record<string, string> = { '−': '-', '·': '*', '×': '*', '÷': '/' };
const NAME_ALIASES: Record<string, string> = { θ: 'theta', π: 'pi' };

const isDigit = (c: string) => c >= '0' && c <= '9';
const isLetter = (c: string) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');

function splitNames(run: string): string[] {
  const parts: string[] = [];
  let i = 0;
  while (i < run.length) {
    const known = LONG_NAMES.find((name) => run.startsWith(name, i));
    const part = known ?? run.charAt(i);
    parts.push(part);
    i += part.length;
  }
  return parts;
}

export function tokenize(source: string): LexResult {
  const tokens: Token[] = [];
  let i = 0;
  const push = (type: TokenType, text: string, at: number, value = NaN) =>
    tokens.push({ type, text, value, column: at + 1 });

  while (i < source.length) {
    const c = source.charAt(i);
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      i++;
    } else if (isDigit(c) || (c === '.' && isDigit(source.charAt(i + 1)))) {
      const start = i;
      while (isDigit(source.charAt(i))) i++;
      if (source.charAt(i) === '.') {
        i++;
        while (isDigit(source.charAt(i))) i++;
      }
      const text = source.slice(start, i);
      push('number', text, start, Number(text));
    } else if (isLetter(c)) {
      const start = i;
      while (isLetter(source.charAt(i))) i++;
      const run = source.slice(start, i);
      const parts = splitNames(run);
      let rest = i;
      while (source.charAt(rest) === ' ') rest++;
      let unknownTail = 0;
      for (let k = parts.length - 1; k >= 0 && parts[k]?.length === 1; k--) unknownTail++;
      if (source.charAt(rest) === '(' && unknownTail >= 3) {
        const name = run.slice(run.length - unknownTail);
        return {
          ok: false,
          error: { message: `unknown function '${name}'`, column: i - unknownTail + 1 },
        };
      }
      let at = start;
      for (const part of parts) {
        push('name', part, at);
        at += part.length;
      }
    } else if (c in NAME_ALIASES) {
      push('name', NAME_ALIASES[c] ?? c, i++);
    } else if ('+-*/^'.includes(c)) {
      push('op', c, i++);
    } else if (c in OPERATOR_ALIASES) {
      push('op', OPERATOR_ALIASES[c] ?? c, i++);
    } else if (c === '(') {
      push('lparen', c, i++);
    } else if (c === ')') {
      push('rparen', c, i++);
    } else if (c === ',') {
      push('comma', c, i++);
    } else if (c === '=') {
      push('equals', c, i++);
    } else {
      const char = String.fromCodePoint(source.codePointAt(i) ?? 0);
      return { ok: false, error: { message: `unexpected character '${char}'`, column: i + 1 } };
    }
  }
  return { ok: true, tokens };
}

export function isFunctionName(name: string): boolean {
  return FUNCTIONS.has(name);
}
