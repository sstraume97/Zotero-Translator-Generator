// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Runs a TranslatorSpec against a live document to preview the item that the
// generated translator would produce. Mirrors the semantics of generator.ts.

import { appliesTo, dedupeEntries, effectiveChain, hasListSource, hasSource, htmlEscape, variantsOf, type Variant } from './generator';
import {
  DEFAULT_VARIANT,
  FILE_KINDS,
  type CreatorMapping,
  type FieldCondition,
  type FieldMapping,
  type FileAttachment,
  type RuleCondition,
  type TagConfig,
  type Transform,
  type TranslatorSpec,
  type ValueChain,
  type ValueSource,
} from './model';
import { resolveField } from './schema';
import * as ZU from './zu';

export interface PreviewAttachment {
  title: string;
  mimeType?: string;
  url?: string;
  snapshot?: boolean;
}

export interface PreviewItem {
  itemType: string;
  creators: ZU.Creator[];
  attachments: PreviewAttachment[];
  tags: { tag: string }[];
  notes: unknown[];
  seeAlso: unknown[];
  [field: string]: unknown;
}

export interface FieldResult {
  id: string;
  field: string;
  value: string;
  /** Number of elements the (first) selector matched; null for non-selector sources. */
  matches: number | null;
  /** The field does not apply to the page's variant (type rule). */
  inactive?: boolean;
  /** The field's condition is not met on this page, so it is not set. */
  skipped?: boolean;
  error?: string;
}

export interface Evaluation {
  detected: string | false;
  /** Name of the matching type rule; '' for the default type; null without rules. */
  variant: string | null;
  item: PreviewItem;
  fields: FieldResult[];
  creatorMatches: Record<string, number>;
  tagMatches: number;
  /** Attachments found per file row. */
  fileMatches: Record<string, { url: string; title: string }[]>;
  /** Text of each note (before HTML), by note id. */
  notes: Record<string, string>;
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

function elementValue(el: Element, attribute: string): string {
  if (!attribute) return ZU.trimInternal(el.textContent ?? '');
  if (URL_ATTRIBUTES.has(attribute)) return (el as any)[attribute] ?? '';
  return ZU.trimInternal(el.getAttribute(attribute) ?? '');
}

/** Mirrors LABEL_HELPER in generator.ts. */
export function valueByLabel(doc: Document, label: string): string {
  label = label.toLowerCase();
  for (const el of doc.querySelectorAll('dt, th, td, strong, b, label, span, div')) {
    if (ZU.trimInternal(el.textContent ?? '').replace(/:$/, '').toLowerCase() !== label) continue;
    if (el.nextElementSibling) return ZU.trimInternal(el.nextElementSibling.textContent ?? '');
    const rest = ZU.trimInternal((el.parentNode?.textContent ?? '').replace(el.textContent ?? '', ''));
    if (rest) return rest.replace(/^:\s*/, '');
  }
  return '';
}

/** Mirrors TEMPLATE_HELPER in generator.ts. */
export function fillTemplate(template: string, values: Record<string, string>): string {
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, name: string) => values[name] || '');
  const kept = template.replace(/\[([^\]]*)\]/g, (_, inner: string) =>
    (inner.match(/\{\w+\}/g) || []).every((part) => values[part.slice(1, -1)]) ? inner : '',
  );
  return ZU.trimInternal(fill(kept));
}

const MONTHS: Record<'nb' | 'en', string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  nb: ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'],
};

/** Mirrors FORMAT_DATE_HELPER in generator.ts. */
export function formatDate(date: string, locale: 'nb' | 'en'): string {
  const iso = ZU.strToISO(date);
  if (!iso) return date;
  const [year, month, day] = iso.split('-').map(Number);
  const months = MONTHS[locale === 'en' ? 'en' : 'nb'];
  if (!month) return String(year);
  if (!day) return `${months[month - 1]} ${year}`;
  return locale === 'en' ? `${months[month - 1]} ${day}, ${year}` : `${day}. ${months[month - 1]} ${year}`;
}

/** Mirrors JSONLD_HELPER in generator.ts. */
export function valueFromJsonLd(doc: Document, path: string): string {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data: any;
    try {
      data = JSON.parse(script.textContent ?? '');
    } catch {
      continue;
    }
    let nodes: any[] = [].concat(data?.['@graph'] || data);
    for (const key of path.split('.')) {
      nodes = nodes.flatMap((node) => (node && typeof node == 'object' ? [].concat(node[key] ?? []) : []));
    }
    const values = nodes
      .filter((v) => typeof v == 'string' || typeof v == 'number')
      .map((v) => ZU.trimInternal(String(v)))
      .filter(Boolean);
    if (values.length) return values.join('; ');
  }
  return '';
}

export function readSource(doc: Document, url: string, source: ValueSource): { value: string; matches: number | null } {
  switch (source.kind) {
    case 'constant':
      return { value: source.value, matches: null };
    case 'jsonld':
      return { value: valueFromJsonLd(doc, source.path), matches: null };
    case 'template': {
      const values: Record<string, string> = {};
      for (const p of source.parts) values[p.name] = evaluateChain(doc, url, p);
      return { value: fillTemplate(source.template, values), matches: null };
    }
    case 'url':
      return { value: url, matches: null };
    case 'label':
      return { value: valueByLabel(doc, source.label), matches: null };
    case 'selector': {
      const els = safeQueryAll(doc, source.selector);
      if (source.all) {
        const value = els.map((el) => elementValue(el, source.attribute)).filter(Boolean).join(source.join ?? ', ');
        return { value, matches: els.length };
      }
      // Mirrors TEXT_WITHOUT_HELPER: remove ignored descendants before reading the text
      if (!source.attribute && source.exclude) {
        if (!els[0]) return { value: '', matches: 0 };
        const clone = els[0].cloneNode(true) as Element;
        for (const child of safeQueryAll(clone, source.exclude)) child.remove();
        return { value: ZU.trimInternal(clone.textContent ?? ''), matches: els.length };
      }
      // A single attribute is read as is, like Zotero's attr(); only lists are trimmed per element
      const el = els[0];
      let value = '';
      if (el) value = source.attribute && !URL_ATTRIBUTES.has(source.attribute) ? (el.getAttribute(source.attribute) ?? '') : elementValue(el, source.attribute);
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
    case 'map': {
      const table = new Map(dedupeEntries(t.entries));
      return table.get(value) || (t.unmatched === 'empty' ? '' : value);
    }
    case 'formatDate':
      return formatDate(value, t.locale);
  }
}

/** The value of a source with its fallbacks and transforms. */
export function evaluateChain(doc: Document, url: string, c: ValueChain): string {
  const chain = effectiveChain(c);
  if (!chain) return c.transforms.reduce(applyTransform, '');
  let value = readSource(doc, url, chain.source).value;
  for (const fb of chain.fallbacks) {
    if (value) break;
    value = readSource(doc, url, fb).value;
  }
  for (const t of c.transforms) value = applyTransform(value, t);
  return value;
}

export function fieldConditionMet(doc: Document, url: string, c: FieldCondition): boolean {
  let ok = false;
  try {
    ok = new RegExp(c.pattern, 'i').test(readSource(doc, url, c.source).value);
  } catch {
    ok = false;
  }
  return c.negate ? !ok : ok;
}

/**
 * Names or tags from elements or from one value, split and cleaned up; mirrors listLines()
 * in generator.ts. `splitFlags` is 'i' for creators.
 */
export function listValues(
  doc: Document,
  url: string,
  c: Pick<CreatorMapping, 'selector' | 'attribute' | 'split' | 'transforms'> & { from?: TagConfig['from']; value?: ValueSource },
  splitFlags = '',
): { values: string[]; matches: number | null } {
  let splitRe: RegExp | null = null;
  try {
    splitRe = c.split ? new RegExp(c.split, splitFlags) : null;
  } catch {
    /* invalid regex: treat as no split */
  }
  const clean = (raw: string) => {
    let v = ZU.trimInternal(raw ?? '');
    for (const t of c.transforms ?? []) v = applyTransform(v, t);
    return v;
  };
  const values: string[] = [];
  if (c.from === 'value' && c.value) {
    const raw = readSource(doc, url, c.value).value;
    if (splitRe) for (const part of raw.split(splitRe)) values.push(clean(part));
    else {
      // Without splitting, the value itself is cleaned up (it is already read and trimmed)
      let v = raw;
      for (const t of c.transforms ?? []) v = applyTransform(v, t);
      values.push(v);
    }
    return { values: values.filter(Boolean), matches: null };
  }
  const els = safeQueryAll(doc, c.selector);
  for (const el of els) {
    const raw = c.attribute ? (el.getAttribute(c.attribute) ?? '') : (el.textContent ?? '');
    for (const part of splitRe ? raw.split(splitRe) : [raw]) values.push(clean(part));
  }
  return { values: values.filter(Boolean), matches: els.length };
}

export function evaluateField(doc: Document, url: string, m: FieldMapping): FieldResult {
  try {
    const first = readSource(doc, url, m.source);
    const value = evaluateChain(doc, url, m);
    const r: FieldResult = { id: m.id, field: m.field, value, matches: first.matches };
    if (m.condition && !fieldConditionMet(doc, url, m.condition)) r.skipped = true;
    return r;
  } catch (e) {
    return { id: m.id, field: m.field, value: '', matches: null, error: String((e as Error).message ?? e) };
  }
}

function testRegex(pattern: string, value: string, flags = ''): boolean {
  try {
    return new RegExp(pattern, flags).test(value);
  } catch {
    return false;
  }
}

export function conditionMatches(doc: Document, url: string, c: RuleCondition): boolean {
  switch (c.kind) {
    case 'url':
      return testRegex(c.pattern, url);
    case 'exists':
      return countMatches(doc, c.selector) > 0;
    case 'value':
      return testRegex(c.pattern, readSource(doc, url, c.source).value, 'i');
  }
}

/** The variant (rule) a page belongs to, or null when no rule matches and there is no default. */
export function pageVariant(spec: TranslatorSpec, doc: Document, url: string): Variant | null {
  const all = variantsOf(spec);
  if (!spec.typeRules.length) return all[0];
  for (const r of spec.typeRules) {
    if (conditionMatches(doc, url, r.condition)) return all.find((v) => v.ruleId === r.id)!;
  }
  return all.find((v) => v.ruleId === DEFAULT_VARIANT) ?? null;
}

function isSinglePage(spec: TranslatorSpec, doc: Document, url: string): boolean | null {
  const { urlPattern, selector } = spec.detection;
  if (!urlPattern && !selector) return null;
  if (urlPattern && !testRegex(urlPattern, url)) return false;
  if (selector && !countMatches(doc, selector)) return false;
  return true;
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

/** Mirrors fileLines() in generator.ts. */
export function findFiles(doc: Document, url: string, f: FileAttachment, seen: Set<string>): { url: string; title: string }[] {
  const out: { url: string; title: string }[] = [];
  const kind = FILE_KINDS[f.kind];
  for (const link of safeQueryAll(doc, f.selector)) {
    let fileURL: string = '';
    if (!f.attribute || URL_ATTRIBUTES.has(f.attribute)) {
      fileURL = (link as any)[f.attribute || 'href'] ?? '';
    } else {
      const raw = link.getAttribute(f.attribute);
      try {
        fileURL = raw ? new URL(raw, url).href : '';
      } catch {
        fileURL = '';
      }
    }
    if (!fileURL || seen.has(fileURL) || (f.urlFilter && !testRegex(f.urlFilter, fileURL, 'i'))) continue;
    seen.add(fileURL);
    const fallback = f.title || kind.title;
    out.push({ url: fileURL, title: f.titleFrom === 'text' ? ZU.trimInternal(link.textContent ?? '') || fallback : fallback });
    if (!f.all) break;
  }
  return out;
}

export function evaluate(spec: TranslatorSpec, doc: Document, url: string): Evaluation {
  const multiple = spec.multiple.enabled && !!spec.multiple.rowSelector;
  const results = multiple ? searchResults(doc, spec.multiple.rowSelector) : [];
  const variant = pageVariant(spec, doc, url);
  const itemType = variant?.itemType ?? spec.itemType;
  const ruleName = !spec.typeRules.length ? null : (spec.typeRules.find((r) => r.id === variant?.ruleId)?.name ?? '');

  // detectWeb
  const single = isSinglePage(spec, doc, url);
  let detected: string | false;
  if (single === null) detected = results.length ? 'multiple' : variant ? variant.itemType : false;
  else if (single) detected = variant ? variant.itemType : false;
  else detected = results.length ? 'multiple' : false;

  const item: PreviewItem = { itemType, creators: [], attachments: [], tags: [], notes: [], seeAlso: [] };
  const v = variant ?? { key: '', itemType, ruleId: '' };

  // Fields: first mapping of a resolved field wins
  const fields = spec.fields.map((m) => {
    const r = evaluateField(doc, url, m);
    if (!appliesTo(m.rules, v)) r.inactive = true;
    return r;
  });
  const claimed = new Set<string>();
  spec.fields.forEach((m, i) => {
    const r = fields[i];
    // Fields without any source are left out of the code, so they don't claim the field either
    if (r.inactive || !effectiveChain(m)) return;
    const name = resolveField(itemType, m.field);
    if (!name || claimed.has(name)) return;
    claimed.add(name);
    if (r.value && !r.skipped) item[name] = r.value;
  });
  if (!spec.useEM && !claimed.has('url') && resolveField(itemType, 'url')) item.url = url;

  const creatorMatches: Record<string, number> = {};
  for (const c of spec.creators) {
    if (!hasListSource(c)) continue;
    const { values, matches } = listValues(doc, url, c, 'i');
    if (matches !== null) creatorMatches[c.id] = matches;
    if (!appliesTo(c.rules, v)) continue;
    for (const name of values) {
      if (c.nameFormat === 'single') item.creators.push({ lastName: name, creatorType: c.creatorType, fieldMode: 1 });
      else item.creators.push(ZU.cleanAuthor(name, c.creatorType, c.nameFormat === 'lastFirst'));
    }
  }

  let tagMatches = 0;
  if (hasListSource(spec.tags)) {
    const { values, matches } = listValues(doc, url, spec.tags);
    tagMatches = matches ?? values.length;
    for (const tag of values) item.tags.push({ tag });
  }

  const notes: Record<string, string> = {};
  for (const n of spec.notes) {
    if (!hasSource(n.source)) continue;
    const text = evaluateChain(doc, url, n);
    notes[n.id] = text;
    if (!text || !appliesTo(n.rules, v)) continue;
    const heading = n.title ? `<h2>${htmlEscape(n.title)}</h2>` : '';
    item.notes.push({ note: `${heading}<p>${ZU.htmlSpecialChars(text).replace(/\n/g, '<br>')}</p>` });
  }

  if (spec.attachments.snapshot) item.attachments.push({ title: 'Snapshot', mimeType: 'text/html' });
  const fileMatches: Evaluation['fileMatches'] = {};
  const seen = new Set<string>();
  for (const f of spec.attachments.files) {
    if (!f.selector) continue;
    if (!appliesTo(f.rules, v)) {
      fileMatches[f.id] = [];
      continue;
    }
    const found = findFiles(doc, url, f, seen);
    fileMatches[f.id] = found;
    const kind = FILE_KINDS[f.kind];
    for (const file of found) {
      const a: PreviewAttachment = { title: file.title };
      if (kind.mimeType) a.mimeType = kind.mimeType;
      if (f.kind === 'link') a.snapshot = false;
      item.attachments.push(a);
    }
  }

  // Zotero adds this after translation (see translate.js _itemDone)
  if (item.libraryCatalog === undefined && itemType !== 'webpage' && resolveField(itemType, 'libraryCatalog')) {
    item.libraryCatalog = spec.meta.label;
  }

  return {
    detected,
    variant: ruleName,
    item,
    fields,
    creatorMatches,
    tagMatches,
    fileMatches,
    notes,
    searchResults: results,
  };
}
