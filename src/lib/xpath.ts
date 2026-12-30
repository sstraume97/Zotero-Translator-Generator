// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Older translators read the page with XPath. Simple expressions have an exact CSS
// equivalent and can be shown as selectors; anything else is left to the code.

const NAME = '[A-Za-z][\\w-]*';
const STRING = `"[^"]*"|'[^']*'`;

function predicate(p: string, tag: string, first: boolean): string | null {
  p = p.trim();
  if (/^\d+$/.test(p)) return first && tag !== '*' && p !== '0' ? `:nth-of-type(${p})` : null;
  const alternatives = splitWord(p, 'or');
  if (alternatives.length > 1) {
    const css = alternatives.map((a) => predicate(a, tag, false));
    return css.some((c) => c === null) ? null : `:is(${css.join(', ')})`;
  }
  let css = '';
  for (const raw of splitWord(p, 'and')) {
    const part = raw.trim();
    const inner = /^(not)?\s*\(([\s\S]*)\)$/.exec(part);
    if (inner) {
      const c = predicate(inner[2], tag, false);
      if (c === null) return null;
      css += inner[1] ? `:not(${c})` : c;
      continue;
    }
    let m = new RegExp(`^@(${NAME})$`).exec(part);
    if (m) {
      css += `[${m[1]}]`;
      continue;
    }
    m = new RegExp(`^@(${NAME})\\s*=\\s*(${STRING})$`).exec(part);
    let op = '=';
    if (!m) {
      m = new RegExp(`^(?:contains|starts-with)\\(\\s*@(${NAME})\\s*,\\s*(${STRING})\\s*\\)$`).exec(part);
      op = part.startsWith('contains') ? '*=' : '^=';
    }
    if (!m) return null;
    const value = m[2].slice(1, -1);
    // An empty string matches everything in XPath but nothing in CSS
    if (/["\\\n]/.test(value) || (!value && op !== '=')) return null;
    css += `[${m[1]}${op}"${value}"]`;
  }
  return css;
}

/** Splits on `and` / `or` outside parentheses and quotes. */
function splitWord(s: string, word: 'and' | 'or'): string[] {
  const out: string[] = [];
  let current = '';
  for (const token of s.match(/"[^"]*"|'[^']*'|\s+|[()]|[^\s()"']+/g) ?? []) {
    const depth = splitDepth(current);
    if (token === word && !depth && /\s$/.test(current)) {
      out.push(current);
      current = '';
    } else current += token;
  }
  return [...out, current].map((x) => x.trim());
}

function splitDepth(s: string): number {
  const plain = s.replace(/"[^"]*"|'[^']*'/g, '');
  return plain.split('(').length - plain.split(')').length;
}

/** Splits on `sep` outside brackets, parentheses and quotes. */
function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (!depth && c === sep) {
      out.push(s.slice(from, i));
      from = i + 1;
    }
  }
  out.push(s.slice(from));
  return out;
}

/** `//div[@id="x"]/h1` → `div[id="x"] > h1`; a final `/@name` gives `attribute`. null = no exact CSS equivalent. */
export function xpathToSelector(xpath: string): { selector: string; attribute: string } | null {
  const paths = splitTop(xpath.trim(), '|').map(onePath);
  if (paths.some((p) => !p)) return null;
  const attribute = paths[0]!.attribute;
  if (paths.some((p) => p!.attribute !== attribute)) return null;
  return { selector: paths.map((p) => p!.selector).join(', '), attribute };
}

function onePath(path: string): { selector: string; attribute: string } | null {
  path = path.trim();
  if (!path.startsWith('/')) return null;
  const segments = splitTop(path, '/').slice(1);
  let css = '';
  let combinator = '';
  let attribute = '';
  for (const [i, raw] of segments.entries()) {
    const seg = raw.trim();
    if (!seg) {
      // `//`: any depth
      if (combinator === ' ' && css) return null;
      combinator = ' ';
      continue;
    }
    if (i === 0 && seg !== 'html') return null; // absolute paths start at the root element
    if (seg.startsWith('@')) {
      // `//a/@href` reads the attribute of the elements themselves
      if (i !== segments.length - 1 || !css || combinator === ' ') return null;
      attribute = seg.slice(1);
      return new RegExp(`^${NAME}$`).test(attribute) ? { selector: css, attribute } : null;
    }
    const m = new RegExp(`^(\\*|${NAME})((?:\\[[^\\]]*\\])*)$`).exec(seg);
    if (!m) return null;
    let step = m[1] === '*' ? '' : m[1];
    const preds = [...m[2].matchAll(/\[([^\]]*)\]/g)].map((x) => x[1]);
    for (const [k, p] of preds.entries()) {
      const c = predicate(p, m[1], k === 0);
      if (c === null) return null;
      step += c;
    }
    css += (css ? (combinator === ' ' ? ' ' : ' > ') : '') + (step || '*');
    combinator = '>';
  }
  return css ? { selector: css, attribute } : null;
}
