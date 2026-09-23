// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Turns a TranslatorSpec into the source of a Zotero web translator.
// The output follows the structure of zotero/translators' .bin/templates/web.js
// and the header/license conventions of .bin/init-translator.mjs.

import {
  EM_TRANSLATOR_ID,
  type CreatorMapping,
  type FieldMapping,
  type Transform,
  type TranslatorSpec,
  type ValueSource,
} from './model';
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
    ...spec.creators.map((c) => c.split),
    ...spec.fields.flatMap((f) => f.transforms.map((t) => ('pattern' in t ? t.pattern : ''))),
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

export function sourceExpr(source: ValueSource): string {
  switch (source.kind) {
    case 'constant':
      return q(source.value);
    case 'url':
      return 'url';
    case 'selector':
      if (!source.attribute) return `ZU.trimInternal(text(doc, ${q(source.selector)}))`;
      if (URL_ATTRIBUTES.has(source.attribute)) {
        return `(doc.querySelector(${q(source.selector)})?.${source.attribute} || '')`;
      }
      return `attr(doc, ${q(source.selector)}, ${q(source.attribute)})`;
  }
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
export function fieldLines(m: FieldMapping, guard: boolean): string[] {
  let expr = sourceExpr(m.source);
  const lines: string[] = [];
  const varName = /^\w+$/.test(m.field) && !['url', 'doc', 'item'].includes(m.field) ? m.field : 'value';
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

export function creatorLines(c: CreatorMapping): string[] {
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
  if (c.split) {
    return [
      `for (let creator of doc.querySelectorAll(${q(c.selector)})) {`,
      `${T}for (let name of creator.textContent.split(${re(c.split, 'i')})) {`,
      `${T}${T}name = ZU.trimInternal(name);`,
      `${T}${T}if (name) ${push('name')}`,
      `${T}}`,
      `}`,
    ];
  }
  return [
    `for (let creator of doc.querySelectorAll(${q(c.selector)})) {`,
    `${T}${push('ZU.trimInternal(creator.textContent)')}`,
    `}`,
  ];
}

function indent(lines: string[], depth: number): string[] {
  const pad = T.repeat(depth);
  return lines.map((l) => (l ? pad + l : l));
}

/** The body lines shared by the EM handler and the plain scrape function. */
function itemLines(spec: TranslatorSpec, em: boolean, itemFields: Set<string>): string[] {
  const lines: string[] = [];
  // Like the preview, the first mapping of a field wins; a second one would also redeclare its variable
  const fields = spec.fields.filter(
    (f, i, all) => (itemFields.has(f.field) || f.field === 'url') && all.findIndex((o) => o.field === f.field) === i,
  );

  for (const f of fields) lines.push(...fieldLines(f, em));
  if (!em && !fields.some((f) => f.field === 'url') && itemFields.has('url')) {
    lines.push('item.url = url;');
  }

  const creators = spec.creators.filter((c) => c.selector);
  if (creators.length) {
    if (em) lines.push('item.creators = [];');
    for (const c of creators) lines.push(...creatorLines(c));
  }

  if (spec.tagSelector) {
    if (em) lines.push('item.tags = [];');
    lines.push(
      `for (let tag of doc.querySelectorAll(${q(spec.tagSelector)})) {`,
      `${T}item.tags.push(ZU.trimInternal(tag.textContent));`,
      `}`,
    );
  }

  const { snapshot, pdfSelector } = spec.attachments;
  if (em) {
    if (!snapshot) lines.push(`item.attachments = item.attachments.filter(a => a.title != 'Snapshot');`);
    if (pdfSelector) lines.push(`item.attachments = item.attachments.filter(a => a.mimeType != 'application/pdf');`);
  } else if (snapshot) {
    lines.push(`item.attachments.push({ title: 'Snapshot', document: doc });`);
  }
  if (pdfSelector) {
    lines.push(
      `let pdfURL = doc.querySelector(${q(pdfSelector)})?.href;`,
      `if (pdfURL) {`,
      `${T}item.attachments.push({ url: pdfURL, title: 'Full Text PDF', mimeType: 'application/pdf' });`,
      `}`,
    );
  }

  lines.push('item.complete();');
  return lines;
}

function scrapeFunction(spec: TranslatorSpec, itemFields: Set<string>): string[] {
  if (spec.useEM) {
    return [
      'async function scrape(doc, url = doc.location.href) {',
      `${T}let translator = Zotero.loadTranslator('web');`,
      `${T}// Embedded Metadata`,
      `${T}translator.setTranslator(${q(EM_TRANSLATOR_ID)});`,
      `${T}translator.setDocument(doc);`,
      `${T}translator.setHandler('itemDone', (_obj, item) => {`,
      ...indent(itemLines(spec, true, itemFields), 2),
      `${T}});`,
      '',
      `${T}let em = await translator.getTranslatorObject();`,
      `${T}em.itemType = ${q(spec.itemType)};`,
      `${T}await em.doWeb(doc, url);`,
      '}',
    ];
  }
  return [
    'async function scrape(doc, url = doc.location.href) {',
    `${T}let item = new Zotero.Item(${q(spec.itemType)});`,
    ...indent(itemLines(spec, false, itemFields), 1),
    '}',
  ];
}

function detectFunction(spec: TranslatorSpec): string[] {
  const conds: string[] = [];
  if (spec.detection.urlPattern) conds.push(`${re(spec.detection.urlPattern)}.test(url)`);
  if (spec.detection.selector) conds.push(`doc.querySelector(${q(spec.detection.selector)})`);
  const multiple = spec.multiple.enabled && spec.multiple.rowSelector;
  const lines = ['function detectWeb(doc, url) {'];

  if (conds.length) {
    lines.push(`${T}if (${conds.join(' && ')}) {`, `${T}${T}return ${q(spec.itemType)};`, `${T}}`);
    if (multiple) {
      lines.push(`${T}else if (getSearchResults(doc, true)) {`, `${T}${T}return 'multiple';`, `${T}}`);
    }
    lines.push(`${T}return false;`);
  } else if (multiple) {
    // Without a single-item condition, list pages have to be recognised first
    lines.push(
      `${T}if (getSearchResults(doc, true)) {`,
      `${T}${T}return 'multiple';`,
      `${T}}`,
      `${T}return ${q(spec.itemType)};`,
    );
  } else {
    lines.push(`${T}return ${q(spec.itemType)};`);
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
  itemFields: Iterable<string>;
  tests?: TestCase[];
  now?: Date;
}

export function generateTranslator(spec: TranslatorSpec, opts: GenerateOptions): string {
  const now = opts.now ?? new Date();
  const itemFields = new Set(opts.itemFields);
  const multiple = spec.multiple.enabled && !!spec.multiple.rowSelector;

  const functions = [
    detectFunction(spec),
    ...(multiple ? [searchResultsFunction(spec.multiple.rowSelector)] : []),
    doWebFunction(multiple),
    scrapeFunction(spec, itemFields),
  ];

  return [
    JSON.stringify(header(spec, formatZoteroDate(now)), null, '\t'),
    '',
    licenseBlock(spec.meta.creator, now.getUTCFullYear()),
    '',
    functions.map((f) => f.join('\n')).join('\n\n'),
    '',
    testCasesBlock(opts.tests ?? []),
    '',
  ].join('\n');
}

export function fileName(spec: TranslatorSpec): string {
  return `${spec.meta.label.replace(/[\\/:*?"<>|]/g, '_').trim() || 'translator'}.js`;
}
