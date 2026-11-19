/**
 * A small CSS tokenizer (a subset of CSS Syntax Level 3, §4), shared by the
 * value sanitizer and the shadcn stylesheet importer.
 *
 * It never decodes escapes: a backslash becomes an `escape` token, so callers can
 * reject it rather than risk an escaped `url(` or `}` slipping through. Comments
 * and `url(` are tokens of their own for the same reason. Every token keeps its
 * exact source slice (`raw`) so callers can re-serialise validated input.
 */

export type CssToken =
  | { type: 'ident'; value: string; raw: string }
  | { type: 'function'; value: string; raw: string }
  | { type: 'at-keyword'; value: string; raw: string }
  | { type: 'hash'; value: string; raw: string }
  | { type: 'string'; value: string; raw: string }
  | { type: 'number'; value: number; raw: string }
  | { type: 'percentage'; value: number; raw: string }
  | { type: 'dimension'; value: number; unit: string; raw: string }
  | { type: 'url'; raw: string }
  | { type: 'comment'; raw: string }
  | { type: 'escape'; raw: string }
  | { type: 'whitespace'; raw: string }
  | { type: 'delim'; raw: string }
  | { type: ',' | ':' | ';' | '(' | ')' | '{' | '}' | '[' | ']'; raw: string };

const PUNCTUATION = new Set([',', ':', ';', '(', ')', '{', '}', '[', ']']);
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;
const NAME_CHAR = /[A-Za-z0-9_\-\u0080-￿]/;
const NAME_START = /[A-Za-z_\u0080-￿]/;
const WHITESPACE = /^[ \t\n\r\f]+/;

/** True if `css[i…]` starts an identifier (`-`, `--`, or a name-start character). */
function startsIdent(css: string, i: number): boolean {
  const [a, b] = [css[i], css[i + 1]];
  if (a === '-') return b === '-' || (b !== undefined && NAME_START.test(b));
  return a !== undefined && NAME_START.test(a);
}

function readName(css: string, i: number): number {
  while (i < css.length && NAME_CHAR.test(css[i])) i++;
  return i;
}

export function tokenize(css: string): CssToken[] {
  const tokens: CssToken[] = [];
  let i = 0;
  while (i < css.length) {
    const rest = css.slice(i);
    const c = css[i];
    const ws = WHITESPACE.exec(rest);
    if (ws) {
      tokens.push({ type: 'whitespace', raw: ws[0] });
      i += ws[0].length;
      continue;
    }
    if (rest.startsWith('/*')) {
      const end = css.indexOf('*/', i + 2);
      const stop = end === -1 ? css.length : end + 2;
      tokens.push({ type: 'comment', raw: css.slice(i, stop) });
      i = stop;
      continue;
    }
    if (c === '\\') {
      tokens.push({ type: 'escape', raw: css.slice(i, i + 2) });
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c && css[j] !== '\n' && css[j] !== '\\') j++;
      if (css[j] !== c) {
        // Unterminated, multi-line or escaped strings are not part of the allowed subset.
        tokens.push({ type: 'escape', raw: css.slice(i, j + 1) });
        i = j + 1;
        continue;
      }
      tokens.push({ type: 'string', value: css.slice(i + 1, j), raw: css.slice(i, j + 1) });
      i = j + 1;
      continue;
    }
    const num = NUMBER.exec(rest);
    if (num && !(c === '-' && startsIdent(css, i))) {
      const numberText = num[0];
      const value = Number(numberText);
      let j = i + numberText.length;
      if (css[j] === '%') {
        tokens.push({ type: 'percentage', value, raw: css.slice(i, j + 1) });
        i = j + 1;
      } else if (startsIdent(css, j)) {
        const end = readName(css, j);
        tokens.push({ type: 'dimension', value, unit: css.slice(j, end).toLowerCase(), raw: css.slice(i, end) });
        i = end;
      } else {
        tokens.push({ type: 'number', value, raw: numberText });
        i = j;
      }
      continue;
    }
    if (startsIdent(css, i)) {
      const end = readName(css, i);
      const name = css.slice(i, end);
      if (css[end] === '(') {
        if (name.toLowerCase() === 'url') {
          const close = css.indexOf(')', end);
          const stop = close === -1 ? css.length : close + 1;
          tokens.push({ type: 'url', raw: css.slice(i, stop) });
          i = stop;
        } else {
          tokens.push({ type: 'function', value: name.toLowerCase(), raw: css.slice(i, end + 1) });
          i = end + 1;
        }
      } else {
        tokens.push({ type: 'ident', value: name, raw: name });
        i = end;
      }
      continue;
    }
    if (c === '#' && i + 1 < css.length && NAME_CHAR.test(css[i + 1])) {
      const end = readName(css, i + 1);
      tokens.push({ type: 'hash', value: css.slice(i + 1, end), raw: css.slice(i, end) });
      i = end;
      continue;
    }
    if (c === '@' && startsIdent(css, i + 1)) {
      const end = readName(css, i + 1);
      tokens.push({ type: 'at-keyword', value: css.slice(i + 1, end).toLowerCase(), raw: css.slice(i, end) });
      i = end;
      continue;
    }
    tokens.push(PUNCTUATION.has(c) ? ({ type: c, raw: c } as CssToken) : { type: 'delim', raw: c });
    i++;
  }
  return tokens;
}

/** Concatenates token sources back into text. */
export const serialize = (tokens: CssToken[]) => tokens.map((t) => t.raw).join('');

/** Drops whitespace tokens (callers that care about separation check it before). */
export const significant = (tokens: CssToken[]) => tokens.filter((t) => t.type !== 'whitespace');

/**
 * Splits a token list at top-level commas (commas inside a function are kept).
 * Returns the raw groups; `)` without a matching function is left for callers to reject.
 */
export function splitTopLevelCommas(tokens: CssToken[]): CssToken[][] {
  const groups: CssToken[][] = [[]];
  let depth = 0;
  for (const t of tokens) {
    if (t.type === 'function' || t.type === '(') depth++;
    if (t.type === ')') depth = Math.max(0, depth - 1);
    if (t.type === ',' && depth === 0) groups.push([]);
    else groups[groups.length - 1].push(t);
  }
  return groups;
}
