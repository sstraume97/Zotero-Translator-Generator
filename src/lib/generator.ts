// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Turns a TranslatorSpec into the source of a Zotero web translator.
// The output follows the structure of zotero/translators' .bin/templates/web.js
// and the header/license conventions of .bin/init-translator.mjs.

import {
  DEFAULT_VARIANT,
  EM_TRANSLATOR_ID,
  FILE_KINDS,
  variantKeys,
  type CreatorMapping,
  type FieldMapping,
  type FileAttachment,
  type RuleCondition,
  type Transform,
  type TranslatorSpec,
  type ValueSource,
} from './model';
import { resolveField } from './schema';
import type { PreviewItem } from './evaluate';

const T = '\t';

/** JS string literal in single quotes. */
export function q(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}

export function isValidRegex(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

/**
 * JS regex literal; `new RegExp(...).source` escapes forward slashes for us.
 * An invalid pattern (e.g. while the user is still typing) becomes `new RegExp('…')`,
 * so generating never throws; the panel reports it via `invalidPatterns()`.
 */
export function re(pattern: string, flags = ''): string {
  if (!isValidRegex(pattern)) return `new RegExp(${q(pattern)}${flags ? `, ${q(flags)}` : ''})`;
  return `/${new RegExp(pattern).source}/${flags}`;
}

/** All regex patterns in the spec that don't compile. */
export function invalidPatterns(spec: TranslatorSpec): string[] {
  const patterns = [
    spec.meta.target,
    spec.detection.urlPattern,
    spec.tags.split,
    ...spec.typeRules.map((r) => ('pattern' in r.condition ? r.condition.pattern : '')),
    ...spec.creators.map((c) => c.split),
    ...spec.fields.flatMap((f) => f.transforms.map((t) => ('pattern' in t ? t.pattern : ''))),
    ...spec.attachments.files.map((f) => f.urlFilter),
  ];
  return [...new Set(patterns.filter((p) => p && !isValidRegex(p)))];
}

/** Zotero's `lastUpdated` format: `YYYY-MM-DD HH:MM:SS` (UTC). */
export function formatZoteroDate(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} `
    + `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

function captureGroupCount(pattern: string): number {
  if (!isValidRegex(pattern)) return 0;
  return new RegExp(`${pattern}|`).exec('')!.length - 1;
}

/** Attributes that should be resolved to absolute URLs via the DOM property. */
const URL_ATTRIBUTES = new Set(['href', 'src']);

/** Expression reading an attribute (or the text) of element variable `el`. */
function elementValueExpr(el: string, attribute: string): string {
  if (!attribute) return `ZU.trimInternal(${el}.textContent)`;
  if (URL_ATTRIBUTES.has(attribute)) return `${el}.${attribute}`;
  return `ZU.trimInternal(${el}.getAttribute(${q(attribute)}) || '')`;
}

export function sourceExpr(source: ValueSource): string {
  switch (source.kind) {
    case 'constant':
      return q(source.value);
    case 'url':
      return 'url';
    case 'label':
      return `getValueByLabel(doc, ${q(source.label)})`;
    case 'selector':
      if (source.all) {
        return `Array.from(doc.querySelectorAll(${q(source.selector)}), el => ${elementValueExpr('el', source.attribute)}).filter(Boolean).join(${q(source.join ?? ', ')})`;
      }
      if (!source.attribute && source.exclude) return `getTextWithout(doc, ${q(source.selector)}, ${q(source.exclude)})`;
      if (!source.attribute) return `ZU.trimInternal(text(doc, ${q(source.selector)}))`;
      if (URL_ATTRIBUTES.has(source.attribute)) {
        return `(doc.querySelector(${q(source.selector)})?.${source.attribute} || '')`;
      }
      return `attr(doc, ${q(source.selector)}, ${q(source.attribute)})`;
  }
}

/** The source followed by its fallbacks: `a || b || c`. */
function sourceChainExpr(m: Pick<FieldMapping, 'source' | 'fallbacks'>): string {
  const exprs = [m.source, ...(m.fallbacks ?? [])].map(sourceExpr);
  return exprs.length === 1 ? exprs[0] : exprs.map(paren).join(' || ');
}

/**
 * True for expressions that can take a member access without parentheses:
 * identifiers, string literals and calls like `ZU.trimInternal(text(doc, 'h1'))`.
 */
export function isAtomic(expr: string): boolean {
  if (/^[\w$]+$/.test(expr) || /^'(?:[^'\\]|\\.)*'$/.test(expr)) return true;
  const m = /^[\w$.]+\(/.exec(expr);
  if (!m) return false;
  // The call's opening parenthesis must close at the very end
  let depth = 0;
  let quote = '';
  for (let i = m[0].length - 1; i < expr.length; i++) {
    const c = expr[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i === expr.length - 1;
  }
  return false;
}

const paren = (expr: string) => (isAtomic(expr) ? expr : `(${expr})`);

/** Applies a transform to an expression. `date` needs its input twice, so it only accepts identifiers. */
function transformExpr(expr: string, t: Transform): string {
  switch (t.kind) {
    case 'regex': {
      const group = captureGroupCount(t.pattern) > 0 ? 1 : 0;
      return `(${paren(expr)}.match(${re(t.pattern)}) || [])[${group}] || ''`;
    }
    case 'replace':
      return `${paren(expr)}.replace(${re(t.pattern, 'g')}, ${q(t.replacement)})`;
    case 'date':
      return `ZU.strToISO(${expr}) || ${expr}`;
    case 'doi':
      return `ZU.cleanDOI(${expr}) || ''`;
    case 'isbn':
      return `ZU.cleanISBN(${expr}) || ''`;
    case 'issn':
      return `ZU.cleanISSN(${expr}) || ''`;
    case 'titleCase':
      return `ZU.capitalizeTitle(${paren(expr)}.toLowerCase(), true)`;
    case 'prefix':
      return `${q(t.value)} + ${paren(expr)}`;
    case 'suffix':
      return `${paren(expr)} + ${q(t.value)}`;
  }
}

const IDENT = /^[A-Za-z_$][\w$]*$/;

/**
 * Code lines that assign a mapped field. Uses a local variable when the value
 * needs a guard (EM mode) or a transform that references its input twice.
 */
export function fieldLines(m: Pick<FieldMapping, 'field' | 'source' | 'fallbacks' | 'transforms'>, guard: boolean): string[] {
  let expr = sourceChainExpr(m);
  const lines: string[] = [];
  const varName = /^\w+$/.test(m.field) && !['url', 'doc', 'item', 'variant'].includes(m.field) ? m.field : 'value';
  let declared = false;

  for (const t of m.transforms) {
    if (t.kind === 'date' && !IDENT.test(expr)) {
      lines.push(`${declared ? '' : 'let '}${varName} = ${expr};`);
      declared = true;
      expr = varName;
    }
    expr = transformExpr(expr, t);
  }

  if (guard && m.source.kind !== 'constant') {
    lines.push(`${declared ? '' : 'let '}${varName} = ${expr};`);
    lines.push(`if (${varName}) item.${m.field} = ${varName};`);
  } else {
    lines.push(`item.${m.field} = ${expr};`);
  }
  return lines;
}

export function creatorLines(c: Pick<CreatorMapping, 'creatorType' | 'selector' | 'attribute' | 'split' | 'nameFormat'>): string[] {
  const push = (name: string) => {
    switch (c.nameFormat) {
      case 'single':
        return `item.creators.push({ lastName: ${name}, creatorType: ${q(c.creatorType)}, fieldMode: 1 });`;
      case 'lastFirst':
        return `item.creators.push(ZU.cleanAuthor(${name}, ${q(c.creatorType)}, true));`;
      default:
        return `item.creators.push(ZU.cleanAuthor(${name}, ${q(c.creatorType)}));`;
    }
  };
  const attribute = c.attribute ?? '';
  const read = `creator.getAttribute(${q(attribute)}) || ''`;
  const raw = attribute ? `(${read})` : 'creator.textContent';
  if (c.split) {
    return [
      `for (let creator of doc.querySelectorAll(${q(c.selector)})) {`,
      `${T}for (let name of ${raw}.split(${re(c.split, 'i')})) {`,
      `${T}${T}name = ZU.trimInternal(name);`,
      `${T}${T}if (name) ${push('name')}`,
      `${T}}`,
      `}`,
    ];
  }
  if (attribute) {
    return [
      `for (let creator of doc.querySelectorAll(${q(c.selector)})) {`,
      `${T}let name = ZU.trimInternal(${read});`,
      `${T}if (name) ${push('name')}`,
      `}`,
    ];
  }
  return [
    `for (let creator of doc.querySelectorAll(${q(c.selector)})) {`,
    `${T}${push('ZU.trimInternal(creator.textContent)')}`,
    `}`,
  ];
}

export function tagLines(tags: TranslatorSpec['tags']): string[] {
  const read = `tag.getAttribute(${q(tags.attribute)}) || ''`;
  const raw = tags.attribute ? `(${read})` : 'tag.textContent';
  if (tags.split) {
    return [
      `for (let tag of doc.querySelectorAll(${q(tags.selector)})) {`,
      `${T}for (let name of ${raw}.split(${re(tags.split)})) {`,
      `${T}${T}name = ZU.trimInternal(name);`,
      `${T}${T}if (name) item.tags.push(name);`,
      `${T}}`,
      `}`,
    ];
  }
  if (tags.attribute) {
    return [
      `for (let tag of doc.querySelectorAll(${q(tags.selector)})) {`,
      `${T}let name = ZU.trimInternal(${read});`,
      `${T}if (name) item.tags.push(name);`,
      `}`,
    ];
  }
  return [
    `for (let tag of doc.querySelectorAll(${q(tags.selector)})) {`,
    `${T}item.tags.push(ZU.trimInternal(tag.textContent));`,
    `}`,
  ];
}

export function fileLines(f: FileAttachment): string[] {
  const kind = FILE_KINDS[f.kind];
  const fallbackTitle = q(f.title || kind.title);
  const title = f.titleFrom === 'text' ? `ZU.trimInternal(link.textContent) || ${fallbackTitle}` : fallbackTitle;
  const props = [`url: fileURL`, `title: ${title}`];
  if (kind.mimeType) props.push(`mimeType: ${q(kind.mimeType)}`);
  if (f.kind === 'link') props.push('snapshot: false');

  const lines = [`for (let link of doc.querySelectorAll(${q(f.selector)})) {`];
  if (!f.attribute || URL_ATTRIBUTES.has(f.attribute)) {
    lines.push(`${T}let fileURL = link.${f.attribute || 'href'};`);
  } else {
    lines.push(
      `${T}let fileURL = link.getAttribute(${q(f.attribute)});`,
      `${T}if (fileURL) fileURL = new URL(fileURL, url).href;`,
    );
  }
  const skip = ['!fileURL', 'seen.has(fileURL)'];
  if (f.urlFilter) skip.push(`!${re(f.urlFilter, 'i')}.test(fileURL)`);
  lines.push(
    `${T}if (${skip.join(' || ')}) continue;`,
    `${T}seen.add(fileURL);`,
    `${T}item.attachments.push({ ${props.join(', ')} });`,
  );
  if (!f.all) lines.push(`${T}break;`);
  lines.push('}');
  return lines;
}

function indent(lines: string[], depth: number): string[] {
  const pad = T.repeat(depth);
  return lines.map((l) => (l ? pad + l : l));
}

// --- Variants (type rules) ----------------------------------------------------

export interface Variant {
  key: string;
  itemType: string;
  /** The rule id, or DEFAULT_VARIANT for the fallback. */
  ruleId: string;
}

/** The variants a spec produces: one per type rule, plus the default. */
export function variantsOf(spec: TranslatorSpec): Variant[] {
  if (!spec.typeRules.length) return [{ key: DEFAULT_VARIANT, itemType: spec.itemType, ruleId: DEFAULT_VARIANT }];
  const keys = variantKeys(spec.typeRules);
  const out: Variant[] = spec.typeRules.map((r) => ({ key: keys.get(r.id)!, itemType: r.itemType, ruleId: r.id }));
  if (spec.ruleFallback === 'default') out.push({ key: DEFAULT_VARIANT, itemType: spec.itemType, ruleId: DEFAULT_VARIANT });
  return out;
}

export function appliesTo(rules: string[] | undefined, v: Variant): boolean {
  return !rules?.length || rules.includes(v.ruleId);
}

/**
 * Collects body lines, wrapping them in variant checks (`if (variant == 'nou') {…}`).
 * Consecutive lines with the same check share one block.
 */
class Body {
  private segments: { cond: string | null; lines: string[] }[] = [];

  constructor(private all: Variant[]) {}

  add(keys: string[] | null, lines: string[]) {
    if (keys && !keys.length) return;
    const cond =
      !keys || keys.length === this.all.length
        ? null
        : keys.length === 1
          ? `variant == ${q(keys[0])}`
          : `[${keys.map(q).join(', ')}].includes(variant)`;
    const last = this.segments[this.segments.length - 1];
    if (last && last.cond === cond) last.lines.push(...lines);
    else this.segments.push({ cond, lines: [...lines] });
  }

  render(): string[] {
    return this.segments.flatMap((s) => (s.cond ? [`if (${s.cond}) {`, ...indent(s.lines, 1), '}'] : s.lines));
  }
}

function conditionExpr(c: RuleCondition): string {
  switch (c.kind) {
    case 'url':
      return `${re(c.pattern)}.test(url)`;
    case 'exists':
      return `doc.querySelector(${q(c.selector)})`;
    case 'value':
      return `${re(c.pattern, 'i')}.test(${sourceExpr(c.source)})`;
  }
}

function variantFunctions(spec: TranslatorSpec): string[] {
  const keys = variantKeys(spec.typeRules);
  const types = variantsOf(spec).map((v) => `${T}${v.key}: ${q(v.itemType)}`);
  // Only declare `url` when a rule reads it (zotero/translators' lint rejects unused trailing parameters)
  const usesUrl = spec.typeRules.some((r) => r.condition.kind === 'url' || (r.condition.kind === 'value' && r.condition.source.kind === 'url'));
  const lines = ['var ITEM_TYPES = {', types.join(',\n'), '};', '', `function getVariant(${usesUrl ? 'doc, url' : 'doc'}) {`];
  for (const r of spec.typeRules) {
    lines.push(`${T}if (${conditionExpr(r.condition)}) return ${q(keys.get(r.id)!)};`);
  }
  lines.push(`${T}return ${spec.ruleFallback === 'default' ? q(DEFAULT_VARIANT) : "''"};`, '}');
  return lines;
}

// --- Item body ------------------------------------------------------------------

const URL_MAPPING: FieldMapping = { id: '__url', field: 'url', source: { kind: 'url' }, fallbacks: [], transforms: [], rules: [] };

/** The body lines shared by the EM handler and the plain scrape function. */
function itemLines(spec: TranslatorSpec, em: boolean): string[] {
  const all = variantsOf(spec);
  const body = new Body(all);
  const keysFor = (rules: string[] | undefined) => all.filter((v) => appliesTo(rules, v)).map((v) => v.key);

  // Fields. Per variant, the first mapping of a (resolved) field wins, like in the preview.
  // Without EM, `item.url = url` is added wherever url isn't mapped.
  const claimed = new Map(all.map((v) => [v.key, new Set<string>()]));
  for (const m of em ? spec.fields : [...spec.fields, URL_MAPPING]) {
    const groups = new Map<string, string[]>();
    for (const v of all) {
      if (!appliesTo(m.rules, v)) continue;
      const name = resolveField(v.itemType, m.field);
      if (!name || claimed.get(v.key)!.has(name)) continue;
      claimed.get(v.key)!.add(name);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name)!.push(v.key);
    }
    for (const [name, keys] of groups) body.add(keys, fieldLines({ ...m, field: name }, em));
  }

  const creators = spec.creators.filter((c) => c.selector);
  if (creators.length && em) body.add([...new Set(creators.flatMap((c) => keysFor(c.rules)))], ['item.creators = [];']);
  for (const c of creators) body.add(keysFor(c.rules), creatorLines(c));

  if (spec.tags.selector) {
    if (em) body.add(null, ['item.tags = [];']);
    body.add(null, tagLines(spec.tags));
  }

  const { snapshot } = spec.attachments;
  const files = spec.attachments.files.filter((f) => f.selector);
  if (em) {
    if (!snapshot) body.add(null, [`item.attachments = item.attachments.filter(a => a.title != 'Snapshot');`]);
    const pdfRows = files.filter((f) => f.kind === 'pdf');
    if (pdfRows.length) {
      body.add([...new Set(pdfRows.flatMap((f) => keysFor(f.rules)))], [`item.attachments = item.attachments.filter(a => a.mimeType != 'application/pdf');`]);
    }
  } else if (snapshot) {
    body.add(null, [`item.attachments.push({ title: 'Snapshot', document: doc });`]);
  }
  if (files.length) {
    body.add(null, ['let seen = new Set();']);
    for (const f of files) body.add(keysFor(f.rules), fileLines(f));
  }

  body.add(null, ['item.complete();']);
  return body.render();
}

function scrapeFunction(spec: TranslatorSpec): string[] {
  const multi = spec.typeRules.length > 0;
  const typeExpr = multi ? `ITEM_TYPES[variant] || ${q(spec.itemType)}` : q(spec.itemType);
  const variantLine = multi ? [`${T}let variant = getVariant(doc, url);`] : [];
  if (spec.useEM) {
    return [
      'async function scrape(doc, url = doc.location.href) {',
      ...variantLine,
      `${T}let translator = Zotero.loadTranslator('web');`,
      `${T}// Embedded Metadata`,
      `${T}translator.setTranslator(${q(EM_TRANSLATOR_ID)});`,
      `${T}translator.setDocument(doc);`,
      `${T}translator.setHandler('itemDone', (_obj, item) => {`,
      ...indent(itemLines(spec, true), 2),
      `${T}});`,
      '',
      `${T}let em = await translator.getTranslatorObject();`,
      `${T}em.itemType = ${typeExpr};`,
      `${T}await em.doWeb(doc, url);`,
      '}',
    ];
  }
  return [
    'async function scrape(doc, url = doc.location.href) {',
    ...variantLine,
    `${T}let item = new Zotero.Item(${typeExpr});`,
    ...indent(itemLines(spec, false), 1),
    '}',
  ];
}

function detectFunction(spec: TranslatorSpec): string[] {
  const conds: string[] = [];
  if (spec.detection.urlPattern) conds.push(`${re(spec.detection.urlPattern)}.test(url)`);
  if (spec.detection.selector) conds.push(`doc.querySelector(${q(spec.detection.selector)})`);
  const multiple = spec.multiple.enabled && spec.multiple.rowSelector;
  const rules = spec.typeRules.length > 0;
  // With a fallback type every page gets a type; with 'none' pages matching no rule aren't detected
  const mayFail = rules && spec.ruleFallback === 'none';
  const typeReturn = !rules
    ? [`return ${q(spec.itemType)};`]
    : mayFail
      ? ['let variant = getVariant(doc, url);', 'if (variant) {', `${T}return ITEM_TYPES[variant];`, '}']
      : ['return ITEM_TYPES[getVariant(doc, url)];'];
  const lines = ['function detectWeb(doc, url) {'];

  if (conds.length) {
    lines.push(`${T}if (${conds.join(' && ')}) {`, ...indent(typeReturn, 2), `${T}}`);
    if (multiple) {
      lines.push(`${T}else if (getSearchResults(doc, true)) {`, `${T}${T}return 'multiple';`, `${T}}`);
    }
    lines.push(`${T}return false;`);
  } else {
    // Without a single-item condition, list pages have to be recognised first
    if (multiple) lines.push(`${T}if (getSearchResults(doc, true)) {`, `${T}${T}return 'multiple';`, `${T}}`);
    lines.push(...indent(typeReturn, 1));
    if (mayFail) lines.push(`${T}return false;`);
  }
  lines.push('}');
  return lines;
}

function searchResultsFunction(rowSelector: string): string[] {
  return [
    'function getSearchResults(doc, checkOnly) {',
    `${T}var items = {};`,
    `${T}var found = false;`,
    `${T}var rows = doc.querySelectorAll(${q(rowSelector)});`,
    `${T}for (let row of rows) {`,
    `${T}${T}let href = row.href;`,
    `${T}${T}let title = ZU.trimInternal(row.textContent);`,
    `${T}${T}if (!href || !title) continue;`,
    `${T}${T}if (checkOnly) return true;`,
    `${T}${T}found = true;`,
    `${T}${T}items[href] = title;`,
    `${T}}`,
    `${T}return found ? items : false;`,
    '}',
  ];
}

function doWebFunction(multiple: boolean): string[] {
  if (!multiple) {
    return ['async function doWeb(doc, url) {', `${T}await scrape(doc, url);`, '}'];
  }
  return [
    'async function doWeb(doc, url) {',
    `${T}if (detectWeb(doc, url) == 'multiple') {`,
    `${T}${T}let items = await Zotero.selectItems(getSearchResults(doc, false));`,
    `${T}${T}if (!items) return;`,
    `${T}${T}for (let url of Object.keys(items)) {`,
    `${T}${T}${T}await scrape(await requestDocument(url));`,
    `${T}${T}}`,
    `${T}}`,
    `${T}else {`,
    `${T}${T}await scrape(doc, url);`,
    `${T}}`,
    '}',
  ];
}

/** Helper emitted when a label source is used; mirrored by `valueByLabel` in evaluate.ts. */
export const LABEL_HELPER = [
  'function getValueByLabel(doc, label) {',
  `${T}label = label.toLowerCase();`,
  `${T}for (let el of doc.querySelectorAll('dt, th, td, strong, b, label, span, div')) {`,
  `${T}${T}if (ZU.trimInternal(el.textContent).replace(/:$/, '').toLowerCase() != label) continue;`,
  `${T}${T}if (el.nextElementSibling) return ZU.trimInternal(el.nextElementSibling.textContent);`,
  `${T}${T}let rest = ZU.trimInternal(el.parentNode.textContent.replace(el.textContent, ''));`,
  `${T}${T}if (rest) return rest.replace(/^:\\s*/, '');`,
  `${T}}`,
  `${T}return '';`,
  '}',
];

/** Helper emitted when a text source ignores some elements; mirrored in evaluate.ts. */
export const TEXT_WITHOUT_HELPER = [
  'function getTextWithout(doc, selector, exclude) {',
  `${T}let el = doc.querySelector(selector);`,
  `${T}if (!el) return '';`,
  `${T}el = el.cloneNode(true);`,
  `${T}for (let child of el.querySelectorAll(exclude)) child.remove();`,
  `${T}return ZU.trimInternal(el.textContent);`,
  '}',
];

function allSources(spec: TranslatorSpec): ValueSource[] {
  return [
    ...spec.fields.flatMap((f) => [f.source, ...(f.fallbacks ?? [])]),
    ...spec.typeRules.flatMap((r) => (r.condition.kind === 'value' ? [r.condition.source] : [])),
  ];
}

export function usesLabelSource(spec: TranslatorSpec): boolean {
  return allSources(spec).some((s) => s.kind === 'label');
}

export function usesTextWithout(spec: TranslatorSpec): boolean {
  return allSources(spec).some((s) => s.kind === 'selector' && !s.attribute && !s.all && !!s.exclude);
}

export function header(spec: TranslatorSpec, lastUpdated: string) {
  return {
    translatorID: spec.meta.translatorID,
    label: spec.meta.label,
    creator: spec.meta.creator,
    target: spec.meta.target,
    minVersion: '5.0',
    maxVersion: '',
    priority: spec.meta.priority,
    inRepository: true,
    translatorType: 4,
    browserSupport: 'gcsibv',
    lastUpdated,
  };
}

function licenseBlock(creator: string, year: number): string {
  return `/*
${T}***** BEGIN LICENSE BLOCK *****

${T}Copyright © ${year} ${creator}

${T}This file is part of Zotero.

${T}Zotero is free software: you can redistribute it and/or modify
${T}it under the terms of the GNU Affero General Public License as published by
${T}the Free Software Foundation, either version 3 of the License, or
${T}(at your option) any later version.

${T}Zotero is distributed in the hope that it will be useful,
${T}but WITHOUT ANY WARRANTY; without even the implied warranty of
${T}MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
${T}GNU Affero General Public License for more details.

${T}You should have received a copy of the GNU Affero General Public License
${T}along with Zotero. If not, see <http://www.gnu.org/licenses/>.

${T}***** END LICENSE BLOCK *****
*/`;
}

export interface TestCase {
  type: 'web';
  url: string;
  /** Wait for the page to finish loading (seconds, or true for Zotero's default) */
  defer?: boolean | number;
  /** Only when detectWeb returns something else than the first item's type */
  detectedItemType?: string | boolean;
  items: PreviewItem[] | 'multiple';
}

const LEADING = ['itemType', 'title', 'caseName', 'subject', 'nameOfAct', 'creators', 'date', 'dateDecided', 'issueDate', 'dateEnacted'];
const TRAILING = ['attachments', 'tags', 'notes', 'seeAlso'];

/** Field order used by zotero/translators' test tooling. */
export function normalizeTestItem(item: PreviewItem): PreviewItem {
  const middle = Object.keys(item).filter((k) => !LEADING.includes(k) && !TRAILING.includes(k)).sort();
  const out: PreviewItem = {} as PreviewItem;
  for (const k of [...LEADING, ...middle, ...TRAILING]) {
    if (k in item) (out as any)[k] = (item as any)[k];
  }
  return out;
}

export function testCasesBlock(tests: TestCase[]): string {
  const normalized = tests.map((t) => (Array.isArray(t.items) ? { ...t, items: t.items.map(normalizeTestItem) } : t));
  return `/** BEGIN TEST CASES **/\nvar testCases = ${JSON.stringify(normalized, null, '\t')}\n/** END TEST CASES **/`;
}

export interface GenerateOptions {
  tests?: TestCase[];
  now?: Date;
}

export function generateTranslator(spec: TranslatorSpec, opts: GenerateOptions = {}): string {
  const now = opts.now ?? new Date();
  const multiple = spec.multiple.enabled && !!spec.multiple.rowSelector;

  const blocks = [
    ...(spec.typeRules.length ? [variantFunctions(spec)] : []),
    detectFunction(spec),
    ...(multiple ? [searchResultsFunction(spec.multiple.rowSelector)] : []),
    doWebFunction(multiple),
    scrapeFunction(spec),
    ...(usesLabelSource(spec) ? [LABEL_HELPER] : []),
    ...(usesTextWithout(spec) ? [TEXT_WITHOUT_HELPER] : []),
  ];

  return [
    JSON.stringify(header(spec, formatZoteroDate(now)), null, '\t'),
    '',
    licenseBlock(spec.meta.creator, now.getUTCFullYear()),
    '',
    blocks.map((f) => f.join('\n')).join('\n\n'),
    '',
    testCasesBlock(opts.tests ?? []),
    '',
  ].join('\n');
}

export function fileName(spec: TranslatorSpec): string {
  return `${spec.meta.label.replace(/[\\/:*?"<>|]/g, '_').trim() || 'translator'}.js`;
}
