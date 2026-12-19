import { tokenize, type ExpressionError } from '../math/lexer';
import { el } from './dom';

export function createEditor(input: HTMLInputElement) {
  const highlight = el('div', 'error-highlight', { 'aria-hidden': 'true' });
  const editor = el('div', 'expression-editor', {}, [input, highlight]);
  const align = () => { highlight.scrollLeft = input.scrollLeft; };
  input.addEventListener('scroll', align);

  function showError(source: string, issue: ExpressionError | undefined): string {
    highlight.replaceChildren();
    highlight.hidden = !issue;
    if (!issue) return '';
    const { start, end, message } = describeError(source, issue);
    if (end > start) {
      highlight.append(source.slice(0, start), el('mark', '', {}, [source.slice(start, end)]), source.slice(end));
      align();
    }
    return message;
  }
  return { editor, showError };
}

function explanation(message: string): string {
  if (message === 'expression is empty') return 'Enter an expression, such as y = sin(x).';
  if (message === "missing ')'") return "Close the highlighted parenthesis with a matching ')'.";
  if (message === "expected 'y' or 'r' before '='") {
    return 'Start with y = or r =, or use both x and y in the equation.';
  }
  const token = message.slice(message.lastIndexOf(" '") + 1);
  if (message.startsWith('missing value after ')) return `Enter a value after ${token}.`;
  if (message.startsWith("expected '(' after ")) return `Add parentheses after ${token}, as in sin(x).`;
  if (message.startsWith('unknown function ')) return `Check the spelling of ${token}.`;
  if (message.startsWith('unexpected number ')) return `Add an operator before ${token}.`;
  if (message.startsWith('unexpected character ')) return `Remove the unsupported character ${token}.`;
  if (message.startsWith('unexpected ')) return `Remove or replace ${token} here.`;
  return `${message}.`;
}

export function describeError(source: string, { column, message }: ExpressionError) {
  // A missing delimiter points between tokens. Mark the unmatched opener
  // or the function that needs parentheses, not the following whitespace.
  let start = column - 1;
  if (message === "missing ')'") {
    let depth = 0;
    for (let i = start - 1; i >= 0; i--) {
      if (source[i] === ')') depth++;
      if (source[i] === '(' && depth-- === 0) {
        start = i;
        break;
      }
    }
  }
  const lexed = tokenize(source);
  let length = 0;
  if (lexed.ok) {
    const token = lexed.tokens.find((item) => message.startsWith("expected '(' after ")
      ? item.column + item.text.length === column : item.column === start + 1);
    if (token) {
      start = token.column - 1;
      // The lexer expands single-character aliases such as theta.
      length = source.startsWith(token.text, start) ? token.text.length : 1;
    }
  } else {
    const rest = source.slice(start);
    length = /^[a-zA-Z]+|^./u.exec(rest)?.[0].length ?? 0;
  }
  return { start, end: start + length, message: `${explanation(message)} (column ${column})` };
}
