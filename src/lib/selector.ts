// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Builds CSS selectors for an element the user clicked. Follows the zotero/translators
// advice: prefer stable hooks (ids, itemprop, semantic attributes, meaningful classes)
// and avoid presentational or generated class names.

export interface SelectorCandidate {
  selector: string;
  matches: number;
  /** Why this candidate was proposed; shown in the UI. */
  kind: 'unique' | 'similar' | 'meta';
}

const STABLE_ATTRS = ['itemprop', 'property', 'name', 'data-testid', 'data-test', 'role', 'rel', 'headers', 'for'];

// Utility-framework and presentational classes that rarely identify content
const PRESENTATIONAL = new RegExp(
  '^(?:' +
    [
      '(?:m|p)[trblxy]?-\\d+',
      'col(?:-\\w+)*',
      'row',
      'd-\\w+',
      'flex(?:-\\w+)*',
      'grid(?:-\\w+)*',
      'text-(?:left|right|center|bold|italic|muted|small|large|sm|lg|xl|\\d+|\\w+-\\d+)',
      'font-\\w+',
      'bg-\\w+',
      'w-\\d+',
      'h-\\d+',
      'hidden',
      'visible(?:-\\w+)?',
      'active',
      'selected',
      'clearfix',
      'container(?:-fluid)?',
      'wrapper',
      'inner',
      'js-\\w+',
      'is-\\w+',
      'has-\\w+',
      'ztg-\\w+',
    ].join('|') +
    ')$',
);

export function isStableClass(c: string): boolean {
  if (c.length < 2 || c.length > 40) return false;
  if (PRESENTATIONAL.test(c)) return false;
  // CSS-in-JS / hashed names: css-1x2y3z, sc-AxjAM, jsx-123, Title_title__a1B2c
  if (/^(?:css|sc|jsx|emotion|styled)-/i.test(c)) return false;
  if (/__[A-Za-z0-9]{4,}$/.test(c) || /_[a-z0-9]{5,}$/i.test(c) && /\d/.test(c)) return false;
  // Mostly digits or random-looking mixes
  if ((c.match(/\d/g)?.length ?? 0) > 2) return false;
  return /^[A-Za-z_-][\w-]*$/.test(c);
}

export function isStableId(id: string): boolean {
  if (!/^[A-Za-z][\w-]*$/.test(id)) return false;
  if ((id.match(/\d/g)?.length ?? 0) > 3) return false;
  if (/^(?:ember|react|radix|headlessui|mui|yui|ext-gen|j_id|ctl\d)/i.test(id)) return false;
  return true;
}

function cssEscape(s: string): string {
  return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s.replace(/([^\w-])/g, '\\$1');
}

function attrValue(v: string): string {
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Selector fragment for one element without positional info. */
export function describe(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id && isStableId(el.id)) return `#${cssEscape(el.id)}`;
  for (const a of STABLE_ATTRS) {
    const v = el.getAttribute(a);
    if (v && v.length < 60 && !/\s{2,}/.test(v)) return `${tag}[${a}=${attrValue(v)}]`;
  }
  const classes = [...el.classList].filter(isStableClass).slice(0, 2);
  return tag + classes.map((c) => `.${cssEscape(c)}`).join('');
}

function nthOfType(el: Element): string {
  const parent = el.parentElement;
  if (!parent) return '';
  const same = [...parent.children].filter((c) => c.tagName === el.tagName);
  return same.length > 1 ? `:nth-of-type(${same.indexOf(el) + 1})` : '';
}

function count(root: ParentNode, selector: string): number {
  try {
    return root.querySelectorAll(selector).length;
  } catch {
    return 0;
  }
}

function hasStableHook(fragment: string): boolean {
  return /[#.[]/.test(fragment);
}

/**
 * Shortest selector (walking up the tree) that matches only `el`.
 * Positional `:nth-of-type` is added only when nothing else distinguishes siblings.
 */
export function uniqueSelector(el: Element, root: Document = el.ownerDocument): string {
  const isUnique = (parts: string[]) => {
    const sel = parts.join(' > ');
    return count(root, sel) === 1 && root.querySelector(sel) === el;
  };
  const parts: string[] = [];
  for (let cur: Element | null = el; cur && cur !== root.documentElement; cur = cur.parentElement) {
    const part = describe(cur);
    parts.unshift(part);
    if (isUnique(parts)) return simplify(parts, el, root);
    // Disambiguate among same-type siblings
    if (!part.startsWith('#')) {
      const nth = nthOfType(cur);
      if (nth) {
        parts[0] = part + nth;
        if (isUnique(parts)) return simplify(parts, el, root);
      }
    }
  }
  // Fall back to a full positional path
  const full: string[] = [];
  for (let e: Element | null = el; e && e !== root.documentElement; e = e.parentElement) {
    full.unshift(describe(e) + nthOfType(e));
  }
  return full.join(' > ');
}

/** Drop intermediate steps and turn `>` into descendant combinators while the result stays unique. */
function simplify(parts: string[], el: Element, root: Document): string {
  const ok = (sel: string) => count(root, sel) === 1 && root.querySelector(sel) === el;
  let best = parts.join(' > ');
  // Try: first + last only
  if (parts.length > 2) {
    const s = `${parts[0]} ${parts[parts.length - 1]}`;
    if (ok(s)) return s;
  }
  // Try: last alone
  if (ok(parts[parts.length - 1])) return parts[parts.length - 1];
  // Remove steps one at a time from the top
  for (let i = 0; i < parts.length - 1; i++) {
    const s = parts.slice(i + 1).join(' > ');
    if (ok(s)) best = s;
    else break;
  }
  return best;
}

/**
 * Selector that matches `el` and its "siblings in content" (other authors, other
 * result links), by dropping positional parts and ids from the unique path.
 */
export function similarSelector(el: Element, root: Document = el.ownerDocument): string {
  const tag = el.tagName.toLowerCase();
  const own = describe(el).replace(/^#.*/, tag);
  // Walk up until an ancestor with a stable hook scopes the match
  for (let anc = el.parentElement, depth = 0; anc && anc !== root.documentElement && depth < 6; anc = anc.parentElement, depth++) {
    const d = describe(anc);
    if (!hasStableHook(d)) continue;
    const sel = `${d} ${own}`;
    const n = count(root, sel);
    if (n > 0 && [...root.querySelectorAll(sel)].includes(el)) return sel;
  }
  return own;
}

export function candidates(el: Element, root: Document = el.ownerDocument): SelectorCandidate[] {
  const out: SelectorCandidate[] = [];
  const add = (selector: string, kind: SelectorCandidate['kind']) => {
    if (!selector || out.some((c) => c.selector === selector)) return;
    out.push({ selector, matches: count(root, selector), kind });
  };
  add(uniqueSelector(el, root), 'unique');
  add(similarSelector(el, root), 'similar');
  return out;
}

export interface MetaTag {
  selector: string;
  key: string;
  value: string;
}

/** Metadata tags on the page (Highwire, Dublin Core, OpenGraph, PRISM ...). */
export function metaTags(doc: Document): MetaTag[] {
  const out: MetaTag[] = [];
  for (const m of doc.querySelectorAll('meta[name], meta[property]')) {
    const attr = m.hasAttribute('name') ? 'name' : 'property';
    const key = m.getAttribute(attr)!;
    const value = m.getAttribute('content') ?? '';
    if (!value || /^(viewport|theme-color|robots|google|msapplication|format-detection|referrer|csrf)/i.test(key)) continue;
    out.push({ selector: `meta[${attr}=${attrValue(key)}]`, key, value });
  }
  return out;
}

export interface JsonLdValue {
  path: string;
  value: string;
}

/**
 * Paths in the page's JSON-LD with an example value, e.g. `author.name` → `Ellen Anne Sara`,
 * following the same rules as getJSONLD() in generated code (@graph, arrays).
 */
export function jsonLdPaths(doc: Document, limit = 80): JsonLdValue[] {
  const out = new Map<string, string>();
  const walk = (v: unknown, path: string, depth: number) => {
    if (out.size >= limit || depth > 5 || v == null) return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, path, depth);
    } else if (typeof v === 'object') {
      for (const [k, x] of Object.entries(v as object)) if (!k.startsWith('@')) walk(x, path ? `${path}.${k}` : k, depth + 1);
    } else if ((typeof v === 'string' || typeof v === 'number') && path && !out.has(path)) {
      out.set(path, String(v).replace(/\s+/g, ' ').trim().slice(0, 80));
    }
  };
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent ?? '');
      for (const node of ([] as unknown[]).concat(data?.['@graph'] || data)) walk(node, '', 0);
    } catch {
      /* invalid JSON-LD is skipped, like in the generated code */
    }
  }
  return [...out].map(([path, value]) => ({ path, value }));
}

/** Keys Embedded Metadata understands; used to hint whether EM is a good base. */
export function looksLikeEMSource(tags: MetaTag[]): boolean {
  return tags.some((t) => /^(citation_|dc\.|dcterms\.|prism\.|eprints\.|bepress_citation_)/i.test(t.key));
}
