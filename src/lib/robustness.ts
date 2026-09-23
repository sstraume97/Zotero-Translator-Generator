// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The robustness check: how many elements each selector in the spec matches on each
// test page. A selector that only works on the page it was picked on shows up as 0.

import { pageVariant, valueByLabel, valueFromJsonLd } from './evaluate';
import { appliesTo } from './generator';
import { DEFAULT_VARIANT, type TranslatorSpec, type ValueChain, type ValueSource } from './model';

export interface SelectorUse {
  /** What the selector is for, e.g. `title`, `author`, `→ NOU` (a type rule), `attachments (pdf)` */
  label: string;
  /** A CSS selector, or `Label: …` for a fact box label */
  selector: string;
  /** 'one' = the first match is used; 'many' = every match is used */
  expect: 'one' | 'many';
  /** Only used on pages of these type rules (ids); empty = all pages */
  rules: string[];
  labelSource?: string;
  jsonldPath?: string;
}

/** The selectors a source reads, including the parts of a template. */
function sourceUses(source: ValueSource, label: string, rules: string[]): SelectorUse[] {
  switch (source.kind) {
    case 'selector':
      return source.selector ? [{ label, selector: source.selector, expect: source.all ? 'many' : 'one', rules }] : [];
    case 'label':
      return source.label ? [{ label, selector: `Label: ${source.label}`, expect: 'one', rules, labelSource: source.label }] : [];
    case 'jsonld':
      return source.path ? [{ label, selector: `JSON-LD: ${source.path}`, expect: 'one', rules, jsonldPath: source.path }] : [];
    case 'template':
      return source.parts.flatMap((p) => chainUses(p, `${label} {${p.name}}`, rules));
    default:
      return [];
  }
}

function chainUses(c: ValueChain, label: string, rules: string[]): SelectorUse[] {
  return [c.source, ...c.fallbacks].flatMap((source, i) => sourceUses(source, i ? `${label} (${i + 1})` : label, rules));
}

/** Every selector the spec uses, in the order of the panel's sections. */
export function selectorUses(spec: TranslatorSpec): SelectorUse[] {
  const uses: SelectorUse[] = [];
  for (const rule of spec.typeRules) {
    const c = rule.condition;
    if (c.kind === 'exists' && c.selector) uses.push({ label: `→ ${rule.name}`, selector: c.selector, expect: 'one', rules: [] });
    if (c.kind === 'value') uses.push(...sourceUses(c.source, `→ ${rule.name}`, []));
  }
  if (spec.detection.selector) uses.push({ label: 'detectWeb', selector: spec.detection.selector, expect: 'one', rules: [] });
  if (spec.multiple.enabled && spec.multiple.rowSelector) {
    uses.push({ label: 'getSearchResults', selector: spec.multiple.rowSelector, expect: 'many', rules: [] });
  }
  for (const m of spec.fields) {
    uses.push(...chainUses(m, m.field, m.rules));
    if (m.condition) uses.push(...sourceUses(m.condition.source, `${m.field} (?)`, m.rules));
  }
  for (const c of spec.creators) {
    if (c.from === 'value') uses.push(...sourceUses(c.value, c.creatorType, c.rules));
    else if (c.selector) uses.push({ label: c.creatorType, selector: c.selector, expect: 'many', rules: c.rules });
  }
  if (spec.tags.from === 'value') uses.push(...sourceUses(spec.tags.value, 'tags', []));
  else if (spec.tags.selector) uses.push({ label: 'tags', selector: spec.tags.selector, expect: 'many', rules: [] });
  for (const n of spec.notes) uses.push(...chainUses(n, 'notes', n.rules));
  for (const f of spec.attachments.files) {
    if (f.selector) uses.push({ label: `attachments (${f.kind})`, selector: f.selector, expect: f.all ? 'many' : 'one', rules: f.rules });
  }
  return uses;
}

/** Matches for one use on a page; null when the selector is invalid. */
export function countMatches(doc: Document, use: SelectorUse): number | null {
  if (use.labelSource !== undefined) return valueByLabel(doc, use.labelSource) ? 1 : 0;
  if (use.jsonldPath !== undefined) return valueFromJsonLd(doc, use.jsonldPath) ? 1 : 0;
  try {
    return doc.querySelectorAll(use.selector).length;
  } catch {
    return null;
  }
}

export interface PageReport {
  /** The type rule the page matches (its name), '' for the default type, null when not detected by the rules */
  rule: string | null;
  /** Per use: matches, null for an invalid selector, undefined when the use does not apply to the page's rule */
  counts: (number | null | undefined)[];
}

export function pageReport(spec: TranslatorSpec, uses: SelectorUse[], doc: Document, url: string): PageReport {
  const variant = pageVariant(spec, doc, url);
  const rule = !variant ? null : variant.ruleId === DEFAULT_VARIANT ? '' : (spec.typeRules.find((r) => r.id === variant.ruleId)?.name ?? '');
  return {
    rule,
    counts: uses.map((use) => (variant && !appliesTo(use.rules, variant) ? undefined : countMatches(doc, use))),
  };
}

/** Parses a fetched page for the check, with links resolved against its address. */
export function parsePage(html: string, url: string): Document {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  if (!doc.querySelector('base[href]')) {
    const base = doc.createElement('base');
    base.href = url;
    (doc.head ?? doc.documentElement).prepend(base);
  }
  return doc;
}
