/**
 * Inline calculator for the search bars.
 *
 * Typing a sum like `1920/2`, `= 15% * 80` or `(3+4)^2` shows the answer as a
 * row above the results. It is a small recursive-descent parser over a fixed
 * grammar: no `eval`, no `Function` (both are blocked by the extension CSP and
 * would run arbitrary code anyway).
 *
 * Grammar:
 *   expr    := term (('+' | '-') term)*
 *   term    := unary (('*' | 'x' | '×' | '/' | '÷' | '%') unary)*   // '%' between two numbers is modulo
 *   unary   := ('-' | '+') unary | power
 *   power   := postfix ('^' unary)?                                  // right associative
 *   postfix := primary '%'?                                          // trailing '%' means percent (/100)
 *   primary := number | '(' expr ')'
 *
 * Keep this module PURE: no DOM / storage access, fully unit-testable.
 */

const MAX_LENGTH = 80;

// Only these characters can appear in a sum. Anything else (letters other than
// the `x` multiply sign, quotes, etc.) means the query is a search, not maths.
const ALLOWED = /^[\d\s.,+\-*/x×÷%^()=]+$/i;

function tokenize(input) {
  const tokens = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === ' ') { i++; continue; }
    if (/[\d.]/.test(ch)) {
      let j = i;
      while (j < input.length && /[\d.]/.test(input[j])) j++;
      const raw = input.slice(i, j);
      if ((raw.match(/\./g) || []).length > 1 || raw === '.') return null;
      tokens.push({ type: 'num', value: Number(raw) });
      i = j;
      continue;
    }
    if ('+-*/%^()'.includes(ch)) { tokens.push({ type: ch }); i++; continue; }
    if (ch === 'x' || ch === 'X' || ch === '×') { tokens.push({ type: '*' }); i++; continue; }
    if (ch === '÷') { tokens.push({ type: '/' }); i++; continue; }
    return null;
  }
  return tokens;
}

function parse(tokens) {
  let pos = 0;
  const peek = () => tokens[pos]?.type;
  const take = () => tokens[pos++];

  const primary = () => {
    const tok = take();
    if (!tok) throw new Error('end');
    if (tok.type === 'num') return tok.value;
    if (tok.type === '(') {
      const v = expr();
      if (take()?.type !== ')') throw new Error('paren');
      return v;
    }
    throw new Error('token');
  };

  // A '%' right after a number is a percent sign unless another value follows
  // it (then it is modulo): `50%` → 0.5, `50 % 7` → 1.
  const startsValue = (t) => t === 'num' || t === '(' || t === '-' || t === '+';
  const postfix = () => {
    let v = primary();
    while (peek() === '%' && !startsValue(tokens[pos + 1]?.type)) {
      take();
      v /= 100;
    }
    return v;
  };

  // `-2^2` is -(2^2), as in maths: power binds tighter than a leading sign.
  const power = () => {
    const base = postfix();
    if (peek() === '^') { take(); return base ** unary(); }
    return base;
  };

  const unary = () => {
    if (peek() === '-') { take(); return -unary(); }
    if (peek() === '+') { take(); return unary(); }
    return power();
  };

  const term = () => {
    let v = unary();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = take().type;
      const rhs = unary();
      if (op === '*') v *= rhs;
      else if (op === '/') v /= rhs;
      else v %= rhs;
    }
    return v;
  };

  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = take().type;
      const rhs = term();
      v = op === '+' ? v + rhs : v - rhs;
    }
    return v;
  }

  const value = expr();
  if (pos !== tokens.length) throw new Error('trailing');
  return value;
}

/** Format a result: up to 10 significant digits, no float noise (0.1+0.2 → 0.3). */
export function formatResult(n) {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return n.toLocaleString('en-US');
  const rounded = Number(n.toPrecision(10));
  if (Math.abs(rounded) >= 1e15 || (rounded !== 0 && Math.abs(rounded) < 1e-6)) {
    return rounded.toExponential(4);
  }
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/**
 * Evaluate a search query as a sum.
 *
 * Returns `{ expression, value, display, explicit }` when the query is maths,
 * else null. `explicit` is true for a leading `=`: only then does a bare Enter
 * copy the answer, so a query that merely looks like a sum still searches.
 * A query counts as maths when it starts with `=`, or when it has at least one
 * operator between numbers (so a bare `2026` or a phone number stays a search).
 *
 * @param {string} query What the user typed.
 * @returns {{ expression: string, value: number, display: string, explicit: boolean } | null}
 */
export function evaluateCalc(query) {
  if (typeof query !== 'string') return null;
  let text = query.trim();
  if (!text || text.length > MAX_LENGTH || !ALLOWED.test(text)) return null;

  const explicit = text.startsWith('=');
  if (explicit) text = text.slice(1).trim();
  if (!text || text.includes('=')) return null;
  // Thousands separators: "1,200 * 3".
  text = text.replace(/(\d),(?=\d{3}\b)/g, '$1');
  if (text.includes(',')) return null;

  const tokens = tokenize(text);
  if (!tokens || tokens.length === 0) return null;

  const hasOperator = tokens.some((t, i) =>
    ['+', '*', '/', '^', '%'].includes(t.type) || (t.type === '-' && i > 0),
  );
  if (!explicit && (!hasOperator || tokens.filter((t) => t.type === 'num').length < 1)) return null;
  // Without `=`, need a number on both sides of something: "-5" or "5%" alone stay searches.
  if (!explicit && tokens.filter((t) => t.type === 'num').length < 2) return null;
  // Dates and phone numbers ("2026-12-24", "980-1234567") are not sums.
  if (!explicit && !/\s/.test(text) && tokens.every((t) => t.type === 'num' || t.type === '-')) return null;

  let value;
  try {
    value = parse(tokens);
  } catch {
    return null;
  }
  if (!Number.isFinite(value)) return null;
  return { expression: text, value, display: formatResult(value), explicit };
}
