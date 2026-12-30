// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Turns a TranslatorSpec into the source of a Zotero web translator.
// The output follows the structure of zotero/translators' .bin/templates/web.js
// and the header/license conventions of .bin/init-translator.mjs.

import {
  DEFAULT_VARIANT,
  EM_TRANSLATOR_ID,
  FILE_KINDS,
  tableName,
  variantKeys,
  type CreatorMapping,
  type FieldCondition,
  type FieldMapping,
  type FileAttachment,
  type NoteMapping,
  type RuleCondition,
  type TagConfig,
  type Transform,
  type TranslatorSpec,
  type ValueChain,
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
    ...spec.fields.map((f) => f.condition?.pattern ?? ''),
    ...allTransforms(spec).map((t) => ('pattern' in t ? t.pattern : '')),
    ...spec.attachments.files.map((f) => f.urlFilter),
  ];
  return [...new Set(patterns.filter((p) => p && !isValidRegex(p)))];
}

// --- Walking the spec --------------------------------------------------------------

/** The chains inside a source (template parts), recursively. */
function nestedChains(source: ValueSource): ValueChain[] {
  if (source.kind !== 'template') return [];
  return source.parts.flatMap((p) => [p, ...chainNested(p)]);
}

function chainNested(c: ValueChain): ValueChain[] {
  return [c.source, ...c.fallbacks].flatMap(nestedChains);
}

/** Every value chain in the spec: fields, notes, and template parts inside any source. */
export function allChains(spec: TranslatorSpec): ValueChain[] {
  const top: ValueChain[] = [...spec.fields, ...spec.notes];
  const loose: ValueSource[] = [
    ...spec.typeRules.flatMap((r) => (r.condition.kind === 'value' ? [r.condition.source] : [])),
    ...spec.fields.flatMap((f) => (f.condition ? [f.condition.source] : [])),
    ...spec.creators.filter((c) => c.from === 'value').map((c) => c.value),
    ...(spec.tags.from === 'value' ? [spec.tags.value] : []),
  ];
  return [...top, ...top.flatMap(chainNested), ...loose.flatMap(nestedChains)];
}

/** Every source in the spec, including fallbacks, conditions and template parts. */
export function allSources(spec: TranslatorSpec): ValueSource[] {
  return [
    ...allChains(spec).flatMap((c) => [c.source, ...c.fallbacks]),
    ...spec.typeRules.flatMap((r) => (r.condition.kind === 'value' ? [r.condition.source] : [])),
    ...spec.fields.flatMap((f) => (f.condition ? [f.condition.source] : [])),
    ...spec.creators.filter((c) => c.from === 'value').map((c) => c.value),
    ...(spec.tags.from === 'value' ? [spec.tags.value] : []),
  ];
}

/** Every transform in the spec. */
export function allTransforms(spec: TranslatorSpec): Transform[] {
  return [...allChains(spec).flatMap((c) => c.transforms), ...spec.creators.flatMap((c) => c.transforms), ...spec.tags.transforms];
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

/** An object key, quoted only when needed (zotero/translators' lint: quote-props as-needed). */
export function objectKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) || /^(0|[1-9]\d*)$/.test(key) ? key : q(key);
}

export function sourceExpr(source: ValueSource): string {
  // A source without selector, label, path or template (not picked yet) reads nothing
  if (!hasSource(source)) return "''";
  switch (source.kind) {
    case 'constant':
      return q(source.value);
    case 'url':
      return 'url';
    case 'label':
      return `getValueByLabel(doc, ${q(source.label)})`;
    case 'jsonld':
      return `getJSONLD(doc, ${q(source.path)})`;
    case 'template': {
      const parts = source.parts.map((p) => `${objectKey(p.name)}: ${valueExpr(p)}`);
      return `fillTemplate(${q(source.template)}, ${parts.length ? `{ ${parts.join(', ')} }` : '{}'})`;
    }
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
function sourceChainExpr(m: Pick<ValueChain, 'source' | 'fallbacks'>): string {
  const exprs = [m.source, ...(m.fallbacks ?? [])].map(sourceExpr);
  return exprs.length === 1 ? exprs[0] : exprs.map(paren).join(' || ');
}

/** A chain as one expression (template parts): transforms that read their input twice repeat it. */
export function valueExpr(c: ValueChain): string {
  return c.transforms.reduce(transformExpr, sourceChainExpr(c));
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
    case 'map':
      return `${t.name}[${expr}] || ${t.unmatched === 'empty' ? "''" : paren(expr)}`;
    case 'formatDate':
      return `formatDate(${expr}, ${q(t.locale)})`;
  }
}

/** Transforms that use their input twice; fieldLines() puts non-trivial input in a variable first. */
const readsTwice = (t: Transform) => t.kind === 'date' || (t.kind === 'map' && t.unmatched !== 'empty');

const IDENT = /^[A-Za-z_$][\w$]*$/;

/**
 * Code lines that assign a mapped field. Uses a local variable when the value
 * needs a guard (EM mode) or a transform that references its input twice.
 */
/**
 * The value of a chain, with transforms that read their input twice given a variable
 * (`varName`) first. Returns the lines declaring it and the final expression.
 */
function chainLines(m: ValueChain, varName: string): { lines: string[]; expr: string; declared: boolean } {
  let expr = sourceChainExpr(m);
  const lines: string[] = [];
  let declared = false;
  for (const t of m.transforms) {
    if (readsTwice(t) && !IDENT.test(expr)) {
      lines.push(`${declared ? '' : 'let '}${varName} = ${expr};`);
      declared = true;
      expr = varName;
    }
    expr = transformExpr(expr, t);
  }
  return { lines, expr, declared };
}

export function fieldLines(m: Pick<FieldMapping, 'field' | 'source' | 'fallbacks' | 'transforms'>, guard: boolean): string[] {
  const varName = /^\w+$/.test(m.field) && !['url', 'doc', 'item', 'variant'].includes(m.field) ? m.field : 'value';
  const { lines, expr, declared } = chainLines(m, varName);
  if (guard && m.source.kind !== 'constant') {
    lines.push(`${declared ? '' : 'let '}${varName} = ${expr};`);
    lines.push(`if (${varName}) item.${m.field} = ${varName};`);
  } else {
    lines.push(`item.${m.field} = ${expr};`);
  }
  return lines;
}

/** `if (/re/i.test(<source>)) {…}` around the lines of a conditional field. */
export function conditionLines(c: FieldCondition, lines: string[]): string[] {
  const test = `${re(c.pattern, 'i')}.test(${sourceExpr(c.source)})`;
  return [`if (${c.negate ? '!' : ''}${test}) {`, ...indent(lines, 1), '}'];
}

/** The expression for one name or tag: transforms applied to the (trimmed) value. */
function listItemExpr(base: string, transforms: Transform[]): string {
  return transforms.reduce(transformExpr, base);
}

export function creatorLines(
  c: Pick<CreatorMapping, 'creatorType' | 'selector' | 'attribute' | 'split' | 'nameFormat'> & Partial<Pick<CreatorMapping, 'from' | 'value' | 'transforms'>>,
  varName = 'name',
): string[] {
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
  return listLines({ ...c, varName, loopVar: 'creator', push, splitFlags: 'i' });
}

/**
 * The loop shared by creators and tags. Elements: one value per element (or per part after
 * splitting). One value: the value itself, or its parts after splitting. Transforms are
 * applied to each name or tag.
 */
function listLines(o: {
  from?: CreatorMapping['from'];
  selector: string;
  attribute: string;
  value?: ValueSource;
  split: string;
  transforms?: Transform[];
  varName: string;
  loopVar: string;
  push: (name: string) => string;
  splitFlags?: string;
}): string[] {
  const transforms = o.transforms ?? [];
  const each = (base: string) => listItemExpr(base, transforms);
  if (o.from === 'value' && o.value) {
    const value = sourceExpr(o.value);
    if (o.split) {
      return [
        `for (let name of ${paren(value)}.split(${re(o.split, o.splitFlags)})) {`,
        `${T}name = ${each('ZU.trimInternal(name)')};`,
        `${T}if (name) ${o.push('name')}`,
        `}`,
      ];
    }
    return [`let ${o.varName} = ${each(value)};`, `if (${o.varName}) ${o.push(o.varName)}`];
  }
  const el = o.loopVar;
  const read = `${el}.getAttribute(${q(o.attribute)}) || ''`;
  const raw = o.attribute ? `(${read})` : `${el}.textContent`;
  if (o.split) {
    return [
      `for (let ${el} of doc.querySelectorAll(${q(o.selector)})) {`,
      `${T}for (let name of ${raw}.split(${re(o.split, o.splitFlags)})) {`,
      `${T}${T}name = ${each('ZU.trimInternal(name)')};`,
      `${T}${T}if (name) ${o.push('name')}`,
      `${T}}`,
      `}`,
    ];
  }
  if (o.attribute || transforms.length) {
    return [
      `for (let ${el} of doc.querySelectorAll(${q(o.selector)})) {`,
      `${T}let name = ${each(`ZU.trimInternal(${o.attribute ? read : `${el}.textContent`})`)};`,
      `${T}if (name) ${o.push('name')}`,
      `}`,
    ];
  }
  return [
    `for (let ${el} of doc.querySelectorAll(${q(o.selector)})) {`,
    `${T}${o.push(`ZU.trimInternal(${el}.textContent)`)}`,
    `}`,
  ];
}

export function tagLines(tags: Pick<TagConfig, 'selector' | 'attribute' | 'split'> & Partial<Pick<TagConfig, 'from' | 'value' | 'transforms'>>): string[] {
  return listLines({ ...tags, varName: 'tag', loopVar: 'tag', push: (name) => `item.tags.push(${name});` });
}

/** `item.notes.push({ note: '<h2>Title</h2><p>' + … + '</p>' })`, escaped with ZU.htmlSpecialChars. */
export function noteLines(n: Pick<NoteMapping, 'title' | 'source' | 'fallbacks' | 'transforms'>, varName = 'note'): string[] {
  const { lines, expr, declared } = chainLines(n, varName);
  lines.push(`${declared ? '' : 'let '}${varName} = ${expr};`);
  const heading = n.title ? `<h2>${htmlEscape(n.title)}</h2>` : '';
  lines.push(`if (${varName}) item.notes.push({ note: ${q(`${heading}<p>`)} + ZU.htmlSpecialChars(${varName}).replace(/\\n/g, '<br>') + '</p>' });`);
  return lines;
}

export function htmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
  return lines.map((l) => l.split('\n').map((x) => (x ? pad + x : x)).join('\n'));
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

const camel = (s: string) => s.replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : '')) || 'value';

/** A source that has something to read (an empty selector or label is not generated). */
export function hasSource(s: ValueSource): boolean {
  switch (s.kind) {
    case 'selector':
      return !!s.selector;
    case 'label':
      return !!s.label;
    case 'jsonld':
      return !!s.path;
    case 'template':
      return !!s.template;
    default:
      return true;
  }
}

/**
 * A chain without the sources that read nothing; the first source that does becomes the main
 * one. null when nothing is left (a field that has not been picked yet is left out).
 */
export function effectiveChain<C extends ValueChain>(c: C): Pick<C, 'source' | 'fallbacks'> | null {
  const [source, ...fallbacks] = [c.source, ...c.fallbacks].filter(hasSource);
  return source ? { source, fallbacks } : null;
}

export function hasListSource(c: { from?: CreatorMapping['from']; selector: string; value?: ValueSource }): boolean {
  return c.from === 'value' ? !!c.value && hasSource(c.value) : !!c.selector;
}

const URL_MAPPING: FieldMapping = { id: '__url', field: 'url', source: { kind: 'url' }, fallbacks: [], transforms: [], rules: [] };

/** The body lines shared by the EM handler and the plain scrape function. */
function itemLines(spec: TranslatorSpec, em: boolean): string[] {
  const all = variantsOf(spec);
  const body = new Body(all);
  const keysFor = (rules: string[] | undefined) => all.filter((v) => appliesTo(rules, v)).map((v) => v.key);

  // Fields. Per variant, the first mapping of a (resolved) field wins, like in the preview.
  // Without EM, `item.url = url` is added wherever url isn't mapped.
  const claimed = new Map(all.map((v) => [v.key, new Set<string>()]));
  for (const field of em ? spec.fields : [...spec.fields, URL_MAPPING]) {
    const chain = effectiveChain(field);
    if (!chain) continue;
    const m = { ...field, ...chain };
    const groups = new Map<string, string[]>();
    for (const v of all) {
      if (!appliesTo(m.rules, v)) continue;
      const name = resolveField(v.itemType, m.field);
      if (!name || claimed.get(v.key)!.has(name)) continue;
      claimed.get(v.key)!.add(name);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name)!.push(v.key);
    }
    for (const [name, keys] of groups) {
      const lines = fieldLines({ ...m, field: name }, em);
      body.add(keys, m.condition ? conditionLines(m.condition, lines) : lines);
    }
  }

  const creators = spec.creators.filter(hasListSource);
  if (creators.length && em) body.add([...new Set(creators.flatMap((c) => keysFor(c.rules)))], ['item.creators = [];']);
  const used = new Map<string, number>();
  const uniqueName = (base: string) => {
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base}${n}`;
  };
  for (const c of creators) {
    const varName = c.from === 'value' && !c.split ? uniqueName(`${camel(c.creatorType)}Name`) : 'name';
    body.add(keysFor(c.rules), creatorLines(c, varName));
  }

  if (hasListSource(spec.tags)) {
    if (em) body.add(null, ['item.tags = [];']);
    body.add(null, tagLines(spec.tags));
  }

  for (const n of spec.notes.filter((x) => hasSource(x.source))) {
    body.add(keysFor(n.rules), noteLines(n, uniqueName('note')));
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
  // Unused parameters must start with _ (zotero/translators' lint)
  const usesDoc = !!spec.detection.selector || !!multiple || rules;
  const usesUrl = !!spec.detection.urlPattern || rules;
  // (ESLint's "after-used": an unused doc is fine when url is used)
  const lines = [`function detectWeb(${usesDoc || usesUrl ? 'doc' : '_doc'}, ${usesUrl ? 'url' : '_url'}) {`];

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

/** Helper emitted when a template is used; mirrored by `fillTemplate` in evaluate.ts. */
export const TEMPLATE_HELPER = [
  'function fillTemplate(template, values) {',
  `${T}let fill = text => text.replace(/\\{(\\w+)\\}/g, (_, name) => values[name] || '');`,
  `${T}// Optional parts in [ ] are left out when one of their values is empty`,
  `${T}let kept = template.replace(/\\[([^\\]]*)\\]/g, (_, inner) => ((inner.match(/\\{\\w+\\}/g) || []).every(part => values[part.slice(1, -1)]) ? inner : ''));`,
  `${T}return ZU.trimInternal(fill(kept));`,
  '}',
];

/** Helper emitted when a date is written out; mirrored by `formatDate` in evaluate.ts. */
export const FORMAT_DATE_HELPER = [
  'function formatDate(date, locale) {',
  `${T}let iso = ZU.strToISO(date);`,
  `${T}if (!iso) return date;`,
  `${T}let [year, month, day] = iso.split('-').map(Number);`,
  `${T}let months = locale == 'en'`,
  `${T}${T}? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']`,
  `${T}${T}: ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];`,
  `${T}if (!month) return String(year);`,
  `${T}if (!day) return months[month - 1] + ' ' + year;`,
  `${T}return locale == 'en' ? months[month - 1] + ' ' + day + ', ' + year : day + '. ' + months[month - 1] + ' ' + year;`,
  '}',
];

/** Helper emitted when JSON-LD is read; mirrored by `valueFromJsonLd` in evaluate.ts. */
export const JSONLD_HELPER = [
  'function getJSONLD(doc, path) {',
  `${T}for (let script of doc.querySelectorAll('script[type="application/ld+json"]')) {`,
  `${T}${T}let data;`,
  `${T}${T}try {`,
  `${T}${T}${T}data = JSON.parse(script.textContent);`,
  `${T}${T}}`,
  `${T}${T}catch (e) {`,
  `${T}${T}${T}continue;`,
  `${T}${T}}`,
  `${T}${T}let nodes = [].concat(data['@graph'] || data);`,
  `${T}${T}for (let key of path.split('.')) {`,
  `${T}${T}${T}nodes = nodes.flatMap(node => (node && typeof node == 'object' ? [].concat(node[key] ?? []) : []));`,
  `${T}${T}}`,
  `${T}${T}let values = nodes.filter(v => typeof v == 'string' || typeof v == 'number').map(v => ZU.trimInternal(String(v))).filter(Boolean);`,
  `${T}${T}if (values.length) return values.join('; ');`,
  `${T}}`,
  `${T}return '';`,
  '}',
];

export function usesTemplate(spec: TranslatorSpec): boolean {
  return allSources(spec).some((s) => s.kind === 'template');
}

export function usesJsonLd(spec: TranslatorSpec): boolean {
  return allSources(spec).some((s) => s.kind === 'jsonld');
}

export function usesFormatDate(spec: TranslatorSpec): boolean {
  return allTransforms(spec).some((t) => t.kind === 'formatDate');
}

/**
 * Gives every lookup table a unique, valid name in place: `Domstoler` → `DOMSTOLER`; a second,
 * different table with the same name becomes `DOMSTOLER_2`. Identical tables share a name.
 */
export function resolveTables(spec: TranslatorSpec, keep: (name: string) => boolean = () => false): { name: string; entries: [string, string][] }[] {
  const tables: { name: string; entries: [string, string][]; key: string }[] = [];
  for (const t of allTransforms(spec)) {
    if (t.kind !== 'map') continue;
    const entries = dedupeEntries(t.entries);
    const key = JSON.stringify(entries);
    if (keep(t.name)) {
      if (!tables.some((x) => x.name === t.name)) tables.push({ name: t.name, entries, key });
      continue;
    }
    const base = tableName(t.name);
    let name = base;
    for (let i = 2; ; i++) {
      const existing = tables.find((x) => x.name === name);
      if (!existing || existing.key === key) break;
      name = `${base}_${i}`;
    }
    t.name = name;
    if (!tables.some((x) => x.name === name)) tables.push({ name, entries, key });
  }
  return tables.map(({ name, entries }) => ({ name, entries }));
}

/** The first entry for a key wins, like the lookup in evaluate.ts (and duplicate keys fail lint). */
export function dedupeEntries(entries: [string, string][]): [string, string][] {
  const seen = new Set<string>();
  return entries.filter(([k]) => !seen.has(k) && !!seen.add(k));
}

export function tableDeclaration(t: { name: string; entries: [string, string][] }): string[] {
  if (!t.entries.length) return [`var ${t.name} = {};`];
  return [`var ${t.name} = {`, t.entries.map(([k, v]) => `${T}${objectKey(k)}: ${q(v)}`).join(',\n'), '};'];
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

export function generateTranslator(input: TranslatorSpec, opts: GenerateOptions = {}): string {
  const now = opts.now ?? new Date();
  // Table names are resolved on a copy, so the settings keep what the user typed
  const spec = structuredClone(input);
  const tables = resolveTables(spec);
  const multiple = spec.multiple.enabled && !!spec.multiple.rowSelector;

  const blocks = [
    ...(tables.length ? [tables.flatMap((t, i) => [...(i ? [''] : []), ...tableDeclaration(t)])] : []),
    ...(spec.typeRules.length ? [variantFunctions(spec)] : []),
    detectFunction(spec),
    ...(multiple ? [searchResultsFunction(spec.multiple.rowSelector)] : []),
    doWebFunction(multiple),
    scrapeFunction(spec),
    ...(usesLabelSource(spec) ? [LABEL_HELPER] : []),
    ...(usesTextWithout(spec) ? [TEXT_WITHOUT_HELPER] : []),
    ...(usesTemplate(spec) ? [TEMPLATE_HELPER] : []),
    ...(usesFormatDate(spec) ? [FORMAT_DATE_HELPER] : []),
    ...(usesJsonLd(spec) ? [JSONLD_HELPER] : []),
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
