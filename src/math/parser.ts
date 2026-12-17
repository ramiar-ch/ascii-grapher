import { isFunctionName, tokenize, type ExpressionError, type Token } from './lexer';

export type BinaryOp = '+' | '-' | '*' | '/' | '^';

export type Node =
  | { type: 'num'; value: number }
  | { type: 'var'; name: string; column: number }
  | { type: 'neg'; arg: Node }
  | { type: 'bin'; op: BinaryOp; left: Node; right: Node }
  | { type: 'call'; fn: string; args: Node[]; column: number };

export type Form = 'explicit' | 'parametric' | 'polar' | 'implicit';

export type Parsed =
  | { form: 'explicit'; expr: Node; params: string[] }
  | { form: 'implicit'; expr: Node; params: string[] }
  | { form: 'parametric'; x: Node; y: Node; params: string[] }
  | { form: 'polar'; expr: Node; params: string[] };

export type ParseResult = { ok: true; value: Parsed } | { ok: false; error: ExpressionError };

export const FORM_VARIABLES: Record<Form, readonly string[]> = {
  explicit: ['x', 't'],
  implicit: ['x', 'y', 't'],
  parametric: ['s', 't'],
  polar: ['theta', 't'],
};
const FORM_LABEL: Record<Form, string> = {
  explicit: 'an explicit',
  implicit: 'an implicit',
  parametric: 'a parametric',
  polar: 'a polar',
};
const RESERVED = new Set(['x', 'y', 's', 'r', 'theta', 't']);
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

class Failure {
  constructor(readonly error: ExpressionError) {}
}

const fail = (message: string, column: number): never => {
  throw new Failure({ message, column });
};

class Parser {
  private i = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly endColumn: number,
  ) {}

  statement(): Parsed {
    const [first, second] = this.tokens;
    if (!first) return fail('expression is empty', 1);

    if (first.type === 'lparen') {
      this.i = 1;
      const x = this.expression();
      if (this.peek()?.type === 'comma') {
        this.i++;
        const y = this.expression();
        this.expectClose();
        this.expectEnd();
        return this.finish({ form: 'parametric', x, y });
      }
      this.i = 0;
    }

    const left = this.expression();
    if (this.peek()?.type !== 'equals') {
      this.expectEnd();
      return this.finish({ form: 'explicit', expr: left });
    }
    this.i++;
    const right = this.expression();
    this.expectEnd();
    const prefix = second?.type === 'equals' ? first.text : undefined;
    if (prefix === 'r') return this.finish({ form: 'polar', expr: right });

    // In y = f(x), the leading y is the output, not a second input.
    const hasX = this.tokens.some((token) => token.text === 'x');
    const hasY = this.tokens.some((token, i) => token.text === 'y' && (prefix !== 'y' || i > 0));
    if (hasX && hasY) {
      return this.finish({ form: 'implicit', expr: { type: 'bin', op: '-', left, right } });
    }
    if (prefix === 'y') return this.finish({ form: 'explicit', expr: right });
    return fail("expected 'y' or 'r' before '='", first.column);
  }

  private finish(
    parsed:
      | { form: 'explicit' | 'polar' | 'implicit'; expr: Node }
      | { form: 'parametric'; x: Node; y: Node },
  ): Parsed {
    const allowed = FORM_VARIABLES[parsed.form];
    const params: string[] = [];
    const visit = (node: Node): void => {
      if (node.type === 'var') {
        if (RESERVED.has(node.name)) {
          if (!allowed.includes(node.name)) {
            fail(`'${node.name}' cannot be used in ${FORM_LABEL[parsed.form]} expression`, node.column);
          }
        } else if (!params.includes(node.name)) {
          params.push(node.name);
        }
      } else if (node.type === 'neg') {
        visit(node.arg);
      } else if (node.type === 'bin') {
        visit(node.left);
        visit(node.right);
      } else if (node.type === 'call') {
        node.args.forEach(visit);
      }
    };
    if (parsed.form === 'parametric') {
      visit(parsed.x);
      visit(parsed.y);
    } else {
      visit(parsed.expr);
    }
    return { ...parsed, params };
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private unexpected(token: Token): never {
    return fail(
      token.type === 'number' ? `unexpected number '${token.text}'` : `unexpected '${token.text}'`,
      token.column,
    );
  }

  private expectEnd(): void {
    const token = this.peek();
    if (token) this.unexpected(token);
  }

  private expectClose(): void {
    const token = this.peek();
    if (!token) fail("missing ')'", this.endColumn);
    else if (token.type !== 'rparen') this.unexpected(token);
    this.i++;
  }

  private expression(): Node {
    let left = this.term();
    for (let token = this.peek(); token?.type === 'op' && (token.text === '+' || token.text === '-'); token = this.peek()) {
      this.i++;
      left = { type: 'bin', op: token.text, left, right: this.term() };
    }
    return left;
  }

  private term(): Node {
    let left = this.unary();
    for (;;) {
      const token = this.peek();
      if (token?.type === 'op' && (token.text === '*' || token.text === '/')) {
        this.i++;
        left = { type: 'bin', op: token.text, left, right: this.unary() };
      } else if (token?.type === 'name' || token?.type === 'lparen') {
        left = { type: 'bin', op: '*', left, right: this.power() };
      } else {
        return left;
      }
    }
  }

  private unary(): Node {
    const token = this.peek();
    if (token?.type === 'op' && token.text === '-') {
      this.i++;
      return { type: 'neg', arg: this.unary() };
    }
    if (token?.type === 'op' && token.text === '+') {
      this.i++;
      return this.unary();
    }
    return this.power();
  }

  private power(): Node {
    const base = this.primary();
    const token = this.peek();
    if (token?.type === 'op' && token.text === '^') {
      this.i++;
      return { type: 'bin', op: '^', left: base, right: this.unary() };
    }
    return base;
  }

  private primary(): Node {
    const token = this.peek();
    if (!token) {
      const previous = this.tokens[this.i - 1];
      return previous
        ? fail(`missing value after '${previous.text}'`, previous.column)
        : fail('expression is empty', 1);
    }
    this.i++;
    if (token.type === 'number') return { type: 'num', value: token.value };
    if (token.type === 'lparen') {
      const inner = this.expression();
      this.expectClose();
      return inner;
    }
    if (token.type !== 'name') return this.unexpected(token);

    if (isFunctionName(token.text)) return this.call(token);
    const constant = CONSTANTS[token.text];
    if (constant !== undefined) return { type: 'num', value: constant };
    return { type: 'var', name: token.text, column: token.column };
  }

  private call(name: Token): Node {
    if (this.peek()?.type !== 'lparen') {
      return fail(`expected '(' after '${name.text}'`, name.column + name.text.length);
    }
    this.i++;
    const args = [this.expression()];
    while (this.peek()?.type === 'comma') {
      this.i++;
      args.push(this.expression());
    }
    this.expectClose();
    const variadic = name.text === 'min' || name.text === 'max';
    if (variadic && args.length < 2) fail(`'${name.text}' needs at least 2 arguments`, name.column);
    if (!variadic && args.length !== 1) fail(`'${name.text}' takes 1 argument`, name.column);
    return { type: 'call', fn: name.text, args, column: name.column };
  }
}

export function parse(source: string): ParseResult {
  const lexed = tokenize(source);
  if (!lexed.ok) return lexed;
  try {
    const parser = new Parser(lexed.tokens, source.trimEnd().length + 1);
    return { ok: true, value: parser.statement() };
  } catch (thrown) {
    if (thrown instanceof Failure) return { ok: false, error: thrown.error };
    throw thrown;
  }
}
