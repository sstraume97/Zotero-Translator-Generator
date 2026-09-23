// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Runs a TranslatorSpec against a live document to preview the item that the
// generated translator would produce. Mirrors the semantics of generator.ts.

import type { FieldMapping, TranslatorSpec, Transform, ValueSource } from './model';
import * as ZU from './zu';

export interface PreviewItem {
  itemType: string;
  creators: ZU.Creator[];
  attachments: { title: string; mimeType: string; url?: string }[];
  tags: { tag: string }[];
  notes: unknown[];
  seeAlso: unknown[];
  [field: string]: unknown;
}

export interface FieldResult {
  id: string;
  field: string;
  value: string;
  /** Number of elements the selector matched; null for non-selector sources. */
  matches: number | null;
  error?: string;
}

export interface Evaluation {
  detected: string | false;
  item: PreviewItem;
  fields: FieldResult[];
  creatorMatches: Record<string, number>;
  tagMatches: number;
  pdfUrl: string;
  searchResults: { url: string; title: string }[];
}

const URL_ATTRIBUTES = new Set(['href', 'src']);

function safeQueryAll(doc: ParentNode, selector: string): Element[] {
  try {
    return [...doc.querySelectorAll(selector)];
  } catch {
    return [];
  }
}

export function countMatches(doc: ParentNode, selector: string): number {
  return selector ? safeQueryAll(doc, selector).length : 0;
}

export function readSource(doc: Document, url: string, source: ValueSource): { value: string; matches: number | null } {
  switch (source.kind) {
    case 'constant':
      return { value: source.value, matches: null };
    case 'url':
      return { value: url, matches: null };
    case 'selector': {
      const els = safeQueryAll(doc, source.selector);
      const el = els[0];
      let value = '';
      if (el) {
        if (!source.attribute) value = ZU.trimInternal(el.textContent ?? '');
        else if (URL_ATTRIBUTES.has(source.attribute)) value = (el as any)[source.attribute] ?? '';
        else value = el.getAttribute(source.attribute) ?? '';
      }
      return { value, matches: els.length };
    }
  }
}

export function applyTransform(value: string, t: Transform): string {
  switch (t.kind) {
    case 'regex': {
      const m = value.match(new RegExp(t.pattern));
      if (!m) return '';
      return (m.length > 1 ? m[1] : m[0]) ?? '';
    }
    case 'replace':
      return value.replace(new RegExp(t.pattern, 'g'), t.replacement);
    case 'date':
      return ZU.strToISO(value) || value;
    case 'doi':
      return ZU.cleanDOI(value) || '';
    case 'isbn':
      return ZU.cleanISBN(value) || '';
    case 'issn':
      return ZU.cleanISSN(value) || '';
    case 'titleCase':
      return ZU.capitalizeTitle(value.toLowerCase());
    case 'prefix':
      return t.value + value;
    case 'suffix':
      return value + t.value;
  }
}

export function evaluateField(doc: Document, url: string, m: FieldMapping): FieldResult {
  try {
    let { value, matches } = readSource(doc, url, m.source);
    for (const t of m.transforms) value = applyTransform(value, t);
    return { id: m.id, field: m.field, value, matches };
  } catch (e) {
    return { id: m.id, field: m.field, value: '', matches: null, error: String((e as Error).message ?? e) };
  }
}

function detect(spec: TranslatorSpec, doc: Document, url: string, hasResults: boolean): string | false {
  const { urlPattern, selector } = spec.detection;
  let single = !!(urlPattern || selector);
  try {
    if (urlPattern && !new RegExp(urlPattern).test(url)) single = false;
  } catch {
    single = false;
  }
  if (selector && !countMatches(doc, selector)) single = false;

  if (urlPattern || selector) {
    if (single) return spec.itemType;
    return hasResults ? 'multiple' : false;
  }
  if (hasResults) return 'multiple';
  return spec.itemType;
}

export function searchResults(doc: Document, rowSelector: string): { url: string; title: string }[] {
  const out: { url: string; title: string }[] = [];
  for (const row of safeQueryAll(doc, rowSelector)) {
    const href = (row as HTMLAnchorElement).href;
    const title = ZU.trimInternal(row.textContent ?? '');
    if (href && title) out.push({ url: href, title });
  }
  return out;
}

export function evaluate(
  spec: TranslatorSpec,
  doc: Document,
  url: string,
  itemFields: Set<string>,
): Evaluation {
  const multiple = spec.multiple.enabled && !!spec.multiple.rowSelector;
  const results = multiple ? searchResults(doc, spec.multiple.rowSelector) : [];

  const item: PreviewItem = { itemType: spec.itemType, creators: [], attachments: [], tags: [], notes: [], seeAlso: [] };
  const seen = new Set<string>();
  const fields = spec.fields.map((m) => evaluateField(doc, url, m));
  for (const r of fields) {
    if (seen.has(r.field) || !(itemFields.has(r.field) || r.field === 'url')) continue;
    seen.add(r.field);
    if (r.value) item[r.field] = r.value;
  }
  if (!spec.useEM && !seen.has('url') && itemFields.has('url')) item.url = url;

  const creatorMatches: Record<string, number> = {};
  for (const c of spec.creators) {
    if (!c.selector) continue;
    const els = safeQueryAll(doc, c.selector);
    creatorMatches[c.id] = els.length;
    for (const el of els) {
      let splitRe: RegExp | null = null;
      try {
        splitRe = c.split ? new RegExp(c.split, 'i') : null;
      } catch {
        /* invalid regex: treat as no split */
      }
      const names = splitRe ? (el.textContent ?? '').split(splitRe) : [el.textContent ?? ''];
      for (let name of names) {
        name = ZU.trimInternal(name ?? '');
        if (!name) continue;
        if (c.nameFormat === 'single') item.creators.push({ lastName: name, creatorType: c.creatorType, fieldMode: 1 });
        else item.creators.push(ZU.cleanAuthor(name, c.creatorType, c.nameFormat === 'lastFirst'));
      }
    }
  }

  const tagEls = spec.tagSelector ? safeQueryAll(doc, spec.tagSelector) : [];
  for (const el of tagEls) {
    const tag = ZU.trimInternal(el.textContent ?? '');
    if (tag) item.tags.push({ tag });
  }

  if (spec.attachments.snapshot) item.attachments.push({ title: 'Snapshot', mimeType: 'text/html' });
  const pdfUrl = spec.attachments.pdfSelector
    ? ((safeQueryAll(doc, spec.attachments.pdfSelector)[0] as HTMLAnchorElement | undefined)?.href ?? '')
    : '';
  if (pdfUrl) item.attachments.push({ title: 'Full Text PDF', mimeType: 'application/pdf' });

  // Zotero adds these after translation (see translate.js _itemDone)
  if (item.libraryCatalog === undefined && spec.itemType !== 'webpage' && itemFields.has('libraryCatalog')) {
    item.libraryCatalog = spec.meta.label;
  }

  return {
    detected: detect(spec, doc, url, results.length > 0),
    item,
    fields,
    creatorMatches,
    tagMatches: tagEls.length,
    pdfUrl,
    searchResults: results,
  };
}
