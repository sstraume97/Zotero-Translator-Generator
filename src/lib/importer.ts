// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Turns an existing translator file back into a TranslatorSpec.
//
// Files made by this extension carry an embedded spec and round-trip exactly.
// For hand-written translators, the code is parsed with acorn and the patterns the
// generator itself produces (text()/attr() assignments, EM handler, creator loops,
// type rules, attachment loops, getSearchResults, detectWeb conditions ...) are
// recognised. Anything else is reported, so the user can decide whether to keep
// the original code.

import { parse } from 'acorn';
import { ancestor, simple } from 'acorn-walk';
import {
  DEFAULT_VARIANT,
  EM_TRANSLATOR_ID,
  FILE_KINDS,
  escapeRegex,
  migrateSpec,
  newCreator,
  newFileAttachment,
  newSpec,
  newTagConfig,
  uid,
  type CreatorMapping,
  type FieldCondition,
  type FieldMapping,
  type FileAttachment,
  type FileKind,
  type NameFormat,
  type RuleCondition,
  type TagConfig,
  type TemplatePart,
  type Transform,
  type TranslatorSpec,
  type ValueSource,
} from './model';
import { isItemType, itemTypes as allItemTypes, resolveField } from './schema';
import { xpathToSelector } from './xpath';
import type { CodeInfo, CodeLink, CustomBlock } from './codeLinks';
import { codeWasEdited, parseTranslatorFile, type ParsedTranslator } from './translatorFile';

type Node = any; // acorn's ESTree nodes; kept loose on purpose
type Vars = Map<string, Node>;

export interface ImportResult {
  spec: TranslatorSpec;
  parsed: ParsedTranslator;
  /** 'embedded' = exact round-trip; 'parsed' = recognised from hand-written code. */
  origin: 'embedded' | 'parsed';
  /** Messages about code that could not be represented in the spec. */
  warnings: string[];
  /** The generator can reproduce the translator's behaviour without losing code. */
  complete: boolean;
  /** Where the settings are in the code, for editing hand-written code from the panel. */
  code: CodeInfo;
}

/** `fromCode` reads the settings from the code even when the file has embedded ones. */
export function importTranslator(raw: string, opts: { fromCode?: boolean } = {}): ImportResult {
  const parsed = parseTranslatorFile(raw);
  const warnings: string[] = [];

  if (!parsed.header) {
    warnings.push('headerMissing');
  } else if (!(parsed.header.translatorType & 4)) {
    warnings.push('notWebTranslator');
  }

  const code = emptyCodeInfo();
  if (parsed.embedded?.spec && !opts.fromCode) {
    const spec = migrateSpec(parsed.embedded.spec);
    if (parsed.header) applyHeader(spec, parsed.header);
    const edited = codeWasEdited(parsed);
    if (edited) warnings.push('editedAfterGeneration');
    return { spec, parsed, origin: 'embedded', warnings, complete: !edited, code };
  }

  const spec = newSpec();
  spec.testUrls = [];
  if (parsed.header) applyHeader(spec, parsed.header);
  const complete = analyzeCode(parsed.code, spec, warnings, code);
  spec.testUrls = parsed.testCases.filter((t: any) => t.type === 'web' && t.url).map((t: any) => t.url);
  return { spec, parsed, origin: 'parsed', warnings, complete: complete && warnings.length === 0, code };
}

export const emptyCodeInfo = (): CodeInfo => ({ links: [], blocks: [], types: [], locked: [], insert: null });

export function applyHeader(spec: TranslatorSpec, h: NonNullable<ParsedTranslator['header']>) {
  spec.meta = {
    translatorID: h.translatorID || spec.meta.translatorID,
    label: h.label ?? spec.meta.label,
    creator: h.creator ?? '',
    target: h.target ?? '',
    priority: typeof h.priority === 'number' ? h.priority : 100,
  };
}

// ---------------------------------------------------------------------------
// AST helpers

const str = (n: Node): string | null => (n?.type === 'Literal' && typeof n.value === 'string' ? n.value : null);
// Regex literals escape `/`; patterns in the spec don't need to
const regexOf = (n: Node): string | null =>
  n?.type === 'Literal' && n.regex ? n.regex.pattern.replace(/(^|[^\\])\\\//g, '$1/') : null;
const isIdent = (n: Node, name?: string) => n?.type === 'Identifier' && (name === undefined || n.name === name);
const unwrapChain = (n: Node): Node => (n?.type === 'ChainExpression' ? n.expression : n);
const propOf = (obj: Node, k: string): Node =>
  obj?.properties?.find((p: Node) => p.key?.name === k || p.key?.value === k)?.value;

/** `ZU.name` / `Zotero.Utilities.name` */
function zuCall(n: Node): string | null {
  if (n?.type !== 'CallExpression' || n.callee.type !== 'MemberExpression' || n.callee.computed) return null;
  const obj = n.callee.object;
  const isZU =
    isIdent(obj, 'ZU') ||
    (obj.type === 'MemberExpression' && isIdent(obj.object, 'Zotero') && obj.property.name === 'Utilities');
  return isZU ? n.callee.property.name : null;
}

/** `X.method(...)` → method name */
function methodCall(n: Node): string | null {
  n = unwrapChain(n);
  if (n?.type !== 'CallExpression' || n.callee.type !== 'MemberExpression' || n.callee.computed) return null;
  return n.callee.property.name;
}

const isDoc = (n: Node) => isIdent(n, 'doc');

/** Marks a variable whose value is not known where it is read (set in a branch, a loop …). */
const UNKNOWN: Node = { type: 'Unknown' };

/** Functions declared in the file being analysed, so that calls to simple helpers can be followed. */
let fileFunctions = new Map<string, Node>();

/** A string known at analysis time: a literal, `'a' + 'b'`, a template, or a variable holding one. */
function constStr(n: Node, vars?: Vars, depth = 0): string | null {
  if (!n || depth > 12) return null;
  const s = str(n);
  if (s !== null) return s;
  if (n.type === 'TemplateLiteral') {
    let out = n.quasis[0].value.cooked;
    for (const [i, e] of n.expressions.entries()) {
      const v = constStr(e, vars, depth + 1);
      if (v === null) return null;
      out += v + n.quasis[i + 1].value.cooked;
    }
    return out;
  }
  if (n.type === 'BinaryExpression' && n.operator === '+') {
    const l = constStr(n.left, vars, depth + 1);
    const r = l === null ? null : constStr(n.right, vars, depth + 1);
    return r === null ? null : l + r;
  }
  if (isIdent(n) && vars?.has(n.name)) return constStr(vars.get(n.name), vars, depth + 1);
  return null;
}

/** `doc.querySelector('sel')` / `doc.querySelectorAll('sel')` → selector */
function querySelectorArg(n: Node, method: 'querySelector' | 'querySelectorAll', vars?: Vars): string | null {
  n = unwrapChain(n);
  if (methodCall(n) !== method || !isDoc(n.callee.object)) return null;
  return constStr(n.arguments[0], vars);
}

const EMPTY = (n: Node): boolean =>
  str(n) === '' || isIdent(n, 'undefined') || (n?.type === 'Literal' && (n.value === null || n.value === false));

/** The body of a helper that only computes a value, as one expression with its local variables. */
function helperBody(fn: Node): { expr: Node; locals: [string, Node][] } | null {
  if (fn.async || fn.generator || fn.params.some((p: Node) => !isIdent(p) && !(p.type === 'AssignmentPattern' && isIdent(p.left)))) return null;
  if (fn.body.type !== 'BlockStatement') return { expr: fn.body, locals: [] };
  const locals: [string, Node][] = [];
  for (const stmt of fn.body.body) {
    if (stmt.type === 'ReturnStatement') return stmt.argument ? { expr: stmt.argument, locals } : null;
    if (stmt.type === 'VariableDeclaration' && stmt.declarations.every((d: Node) => isIdent(d.id) && d.init)) {
      for (const d of stmt.declarations) locals.push([d.id.name, d.init]);
      continue;
    }
    // `if (!el) return '';`
    if (stmt.type === 'IfStatement' && !stmt.alternate && stmt.test.type === 'UnaryExpression' && stmt.test.operator === '!') {
      const ret = stmt.consequent.type === 'BlockStatement' ? stmt.consequent.body[0] : stmt.consequent;
      if (ret?.type === 'ReturnStatement' && (!ret.argument || EMPTY(ret.argument))) continue;
    }
    return null;
  }
  return null;
}

/** Replaces variables in an expression with what they hold, so it can be read in another scope. */
function resolveExpr(n: Node, vars: Vars, depth = 0): Node {
  let out = n;
  if (depth > 6) return UNKNOWN;
  const names = identifiers(n);
  for (const name of names) {
    if (!vars.has(name)) continue;
    const rest = new Map(vars);
    rest.delete(name);
    out = substitute(out, name, resolveExpr(vars.get(name), rest, depth + 1));
  }
  return out;
}

/** A call to a helper in the file, as the expression it returns with the arguments filled in. */
function inlineCall(n: Node, vars: Vars): Node | null {
  n = unwrapChain(n);
  if (n?.type !== 'CallExpression' || !isIdent(n.callee) || n.arguments.some((a: Node) => a.type === 'SpreadElement')) return null;
  const fn = fileFunctions.get(n.callee.name);
  const body = fn && helperBody(fn);
  if (!body) return null;
  const scope: Vars = new Map();
  fn.params.forEach((p: Node, i: number) => {
    const name = p.type === 'AssignmentPattern' ? p.left.name : p.name;
    const arg = n.arguments[i];
    const value = arg ? resolveExpr(arg, vars) : p.type === 'AssignmentPattern' ? p.right : UNKNOWN;
    if (!isIdent(value, name)) scope.set(name, value);
  });
  for (const [name, init] of body.locals) scope.set(name, resolveExpr(init, scope));
  return resolveExpr(body.expr, scope);
}

/** An expression for one element on the page → its selector. */
function elementSelector(n: Node, vars: Vars, depth = 0): string | null {
  n = unwrapChain(n);
  if (!n || depth > 8) return null;
  if (isIdent(n) && vars.has(n.name)) return elementSelector(vars.get(n.name), vars, depth + 1);
  const sel = querySelectorArg(n, 'querySelector', vars);
  if (sel !== null) return sel;
  if (methodCall(n) === 'getElementById' && isDoc(n.callee.object)) {
    const id = constStr(n.arguments[0], vars);
    return id && /^[A-Za-z][\w-]*$/.test(id) ? `#${id}` : null;
  }
  // `ZU.xpath(doc, '…')[0]`
  if (n.type === 'MemberExpression' && n.computed && n.property.type === 'Literal' && n.property.value === 0) {
    return elementList(n.object, vars, depth + 1);
  }
  const inlined = inlineCall(n, vars);
  return inlined ? elementSelector(inlined, new Map(), depth + 1) : null;
}

/** An expression for several elements on the page → their selector. */
function elementList(n: Node, vars: Vars, depth = 0): string | null {
  n = unwrapChain(n);
  if (!n || depth > 8) return null;
  if (isIdent(n) && vars.has(n.name)) return elementList(vars.get(n.name), vars, depth + 1);
  const sel = querySelectorArg(n, 'querySelectorAll', vars);
  if (sel !== null) return sel;
  if (['getElementsByClassName', 'getElementsByTagName'].includes(methodCall(n) ?? '') && isDoc(n.callee.object)) {
    const name = constStr(n.arguments[0], vars);
    return name && /^[A-Za-z][\w-]*$/.test(name) ? (methodCall(n) === 'getElementsByClassName' ? `.${name}` : name) : null;
  }
  if (zuCall(n) === 'xpath' && isDoc(n.arguments[0]) && n.arguments.length === 2) {
    const css = xpathToSelector(constStr(n.arguments[1], vars) ?? '');
    return css && !css.attribute ? css.selector : null;
  }
  if (n.type === 'ArrayExpression' && n.elements.length === 1 && n.elements[0]?.type === 'SpreadElement') return elementList(n.elements[0].argument, vars, depth + 1);
  if (methodCall(n) === 'from' && isIdent(n.callee.object, 'Array') && n.arguments.length === 1) return elementList(n.arguments[0], vars, depth + 1);
  return null;
}

/**
 * Attribute read from an element in an expression:
 * `ZU.trimInternal(el.textContent)` → '', `el.href` → 'href', `el.getAttribute('x')` → 'x'.
 */
function elementAttribute(n: Node, isEl: (n: Node) => boolean): string | null {
  n = unwrapChain(n);
  if (!n) return null;
  if (zuCall(n) === 'trimInternal' || zuCall(n) === 'trim') return elementAttribute(n.arguments[0], isEl);
  if (methodCall(n) === 'trim' && !n.arguments.length) return elementAttribute(n.callee.object, isEl);
  if (n.type === 'LogicalExpression' && n.operator === '||' && str(n.right) === '') return elementAttribute(n.left, isEl);
  if (n.type === 'MemberExpression' && !n.computed && isEl(n.object)) {
    const p = n.property.name;
    if (p === 'textContent' || p === 'innerText') return '';
    if (p === 'href' || p === 'src' || p === 'content') return p;
  }
  if (methodCall(n) === 'getAttribute' && isEl(n.callee.object)) return str(n.arguments[0]);
  // `new URL(el.getAttribute('x'), url).href`
  if (n.type === 'MemberExpression' && n.property?.name === 'href' && n.object.type === 'NewExpression' && isIdent(n.object.callee, 'URL')) {
    return elementAttribute(n.object.arguments[0], isEl);
  }
  return null;
}

/** Names of the variables an expression reads (not property names). */
function identifiers(n: Node, out = new Set<string>()): Set<string> {
  if (!n || typeof n !== 'object') return out;
  if (isIdent(n)) out.add(n.name);
  for (const [k, v] of Object.entries(n)) {
    if ((k === 'property' && n.type === 'MemberExpression' && !n.computed) || (k === 'key' && !n.computed)) continue;
    if (Array.isArray(v)) v.forEach((x) => identifiers(x, out));
    else if (v && typeof v === 'object' && typeof (v as Node).type === 'string') identifiers(v, out);
  }
  return out;
}

/** The regex of a literal with exactly one of these flag sets. */
const regexWith = (n: Node, ...flags: string[]): string | null => (n?.regex && flags.includes(n.regex.flags) ? regexOf(n) : null);

const groupCount = (pattern: string): number => new RegExp(`${pattern}|`).exec('')!.length - 1;


/** Structural equality of two expressions (positions and raw text ignored). */
function sameNode(a: Node, b: Node): boolean {
  const skip = new Set(['start', 'end', 'loc', 'range', 'raw']);
  const norm = (n: Node): unknown =>
    Array.isArray(n) ? n.map(norm) : n && typeof n === 'object' ? Object.fromEntries(Object.entries(n).filter(([k]) => !skip.has(k)).map(([k, v]) => [k, norm(v)])) : n;
  return JSON.stringify(norm(unwrapChain(a))) === JSON.stringify(norm(unwrapChain(b)));
}

/** Top-level lookup tables (`var COURTS = { hr: '…' }`) of the file being analysed. */
let tables = new Map<string, [string, string][]>();

/** `{ hr: 'Norges Høyesterett', 'x-y': '…' }` with only string values → entries; otherwise null. */
function tableEntries(obj: Node): [string, string][] | null {
  if (obj?.type !== 'ObjectExpression') return null;
  const entries: [string, string][] = [];
  for (const p of obj.properties) {
    if (p.type !== 'Property' || p.computed) return null;
    const key = p.key.type === 'Identifier' ? p.key.name : p.key.type === 'Literal' ? String(p.key.value) : null;
    const value = str(p.value);
    if (key === null || value === null) return null;
    entries.push([key, value]);
  }
  return entries;
}

/** Marks the value a name or tag transform starts from (see parseListPush). */
const BASE = '\u0000base';

interface Parsed {
  source: ValueSource;
  fallbacks: ValueSource[];
  transforms: Transform[];
}

const plain = (source: ValueSource): Parsed => ({ source, fallbacks: [], transforms: [] });

/**
 * Recognises the value expressions generator.ts emits (and common hand-written equivalents).
 * `base` marks the expression a name or tag is cleaned up from; it parses as a constant BASE.
 */
export function parseValue(node: Node, vars: Vars, depth = 0, base?: (n: Node) => boolean): Parsed | null {
  if (!node || depth > 16) return null;
  node = unwrapChain(node);
  if (base?.(node) && !(isIdent(node) && vars.has(node.name))) return plain({ kind: 'constant', value: BASE });
  const recurse = (n: Node) => parseValue(n, vars, depth + 1, base);
  const withT = (inner: Parsed | null, t: Transform): Parsed | null => (inner ? { ...inner, transforms: [...inner.transforms, t] } : null);

  /** `value` when `test` only checks that what it reads is there; otherwise null. */
  const whenPresent = (test: Node, valueNode: Node): Parsed | null => {
    const value = recurse(valueNode);
    if (!value || value.fallbacks.length) return null;
    const el = elementSelector(test, vars);
    if (el !== null) return value.source.kind === 'selector' && !value.source.all && value.source.selector === el ? value : null;
    const tested = recurse(test);
    return tested && !tested.transforms.length && !tested.fallbacks.length && JSON.stringify(tested.source) === JSON.stringify(value.source) ? value : null;
  };

  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'string' ? plain({ kind: 'constant', value: node.value }) : null;
    case 'TemplateLiteral':
{
      if (node.expressions.length === 0) return plain({ kind: 'constant', value: node.quasis[0].value.cooked });
      const texts = node.quasis.map((x: Node) => x.value.cooked);
      return templateOf(texts, node.expressions.map((e: Node) => parseValue(e, vars, depth + 1)));
    }
    case 'Identifier':
      if (node.name === 'url') return plain({ kind: 'url' });
      if (vars.has(node.name)) {
        const v = vars.get(node.name);
        vars.delete(node.name); // guard against cycles
        const r = recurse(v);
        vars.set(node.name, v);
        return r;
      }
      return null;
    case 'ConditionalExpression':
      // `el ? el.textContent : ''`
      return EMPTY(node.alternate) ? whenPresent(node.test, node.consequent) : null;
    case 'LogicalExpression': {
      // `date && date.slice(0, 10)`
      if (node.operator === '&&') return whenPresent(node.left, node.right);
      if (node.operator !== '||') return null;
      // Table lookup: `TABLE[x] || x` (keep) / `TABLE[x] || ''` (empty)
      const l = node.left;
      if (l.type === 'MemberExpression' && l.computed && isIdent(l.object) && tables.has(l.object.name)) {
        const unmatched = str(node.right) === '' ? 'empty' : sameNode(node.right, l.property) ? 'keep' : null;
        if (!unmatched) return null;
        return withT(recurse(l.property), { kind: 'map', name: l.object.name, entries: tables.get(l.object.name)!, unmatched });
      }
      // `x || ''`, `ZU.strToISO(d) || d`, `(...)?.href || ''`
      if (str(node.right) === '' || zuCall(node.left) === 'strToISO') return recurse(node.left);
      // Fallback chain `a || b || c`
      const left = recurse(node.left);
      const right = recurse(node.right);
      if (!left || !right || left.transforms.length || right.transforms.length || right.fallbacks.length) return null;
      return { source: left.source, fallbacks: [...left.fallbacks, right.source], transforms: [] };
    }
    case 'BinaryExpression': {
      if (node.operator !== '+') return null;
      const l = str(node.left);
      const r = str(node.right);
      if (l !== null && r === null) return withT(recurse(node.right), { kind: 'prefix', value: l });
      if (r !== null && l === null) return withT(recurse(node.left), { kind: 'suffix', value: r });
      if (l !== null && r !== null) return plain({ kind: 'constant', value: l + r });
      return templateOf(['', '', ''], [parseValue(node.left, vars, depth + 1), parseValue(node.right, vars, depth + 1)]);
    }
    case 'MemberExpression': {
      // `doc.querySelector('sel')?.href`, `el.textContent`, `el.content`
      if (!node.computed && ['href', 'src', 'content', 'textContent', 'innerText'].includes(node.property.name)) {
        const sel = elementSelector(node.object, vars);
        const p = node.property.name;
        if (sel) return plain({ kind: 'selector', selector: sel, attribute: p === 'textContent' || p === 'innerText' ? '' : p });
        if (p === 'href' && isDoc(node.object.object) && node.object.property?.name === 'location') return plain({ kind: 'url' });
      }
      if (!node.computed && node.property.name === 'title' && isDoc(node.object)) return plain({ kind: 'selector', selector: 'title', attribute: '' });
      // `JSON.parse(text(doc, 'script[type="application/ld+json"]')).headline`
      const path = jsonLdPath(node, vars);
      if (path) return plain({ kind: 'jsonld', path });
      if (node.computed && node.property.type === 'Literal') {
        let object = unwrapChain(node.object);
        if (isIdent(object) && vars.has(object.name)) object = unwrapChain(vars.get(object.name));
        // `(X.match(/re/) || [])[n]`, `X.match(/re/)[n]`
        const call = object?.type === 'LogicalExpression' && object.right.type === 'ArrayExpression' ? unwrapChain(object.left) : object;
        if (methodCall(call) === 'match') {
          const pattern = regexWith(call.arguments[0], '');
          // The clean-up keeps the first group, or the whole match when there is none
          if (pattern !== null && node.property.value === (groupCount(pattern) ? 1 : 0)) return withT(recurse(call.callee.object), { kind: 'regex', pattern });
        }
        // `X.split(' - ')[0]`
        if (methodCall(call) === 'split' && node.property.value === 0) {
          const sep = str(call.arguments[0]);
          if (sep) return withT(recurse(call.callee.object), { kind: 'regex', pattern: sep.length === 1 ? `^[^${sep.replace(/[\\\]^-]/g, '\\$&')}]*` : `^(?:(?!${escapeRegex(sep)}).)*` });
        }
      }
      return null;
    }
    case 'CallExpression': {
      const zu = zuCall(node);
      if (zu) {
        const arg = node.arguments[0];
        switch (zu) {
          case 'trimInternal':
          case 'trim':
            return recurse(arg);
          case 'xpathText': {
            // Joins every match, with `, ` unless another delimiter is given
            if (!isDoc(arg)) return null;
            const css = xpathToSelector(constStr(node.arguments[1], vars) ?? '');
            const join = node.arguments.length > 3 ? str(node.arguments[3]) : ', ';
            // XPath gives `href` as written, a selector source gives the full address
            if (!css || join === null || ['href', 'src'].includes(css.attribute)) return null;
            return plain({ kind: 'selector', selector: css.selector, attribute: css.attribute, all: true, join });
          }
          case 'strToISO':
            return withT(recurse(arg), { kind: 'date' });
          case 'cleanDOI':
            return withT(recurse(arg), { kind: 'doi' });
          case 'cleanISBN':
            return withT(recurse(arg), { kind: 'isbn' });
          case 'cleanISSN':
            return withT(recurse(arg), { kind: 'issn' });
          case 'capitalizeTitle': {
            // capitalizeTitle(x.toLowerCase(), true)
            const inner = methodCall(arg) === 'toLowerCase' ? arg.callee.object : arg;
            return withT(recurse(inner), { kind: 'titleCase' });
          }
          default:
            return null;
        }
      }
      // text(doc, 'sel') / attr(doc, 'sel', 'attr'); of the index arguments only 0 is the same
      const first = (i: number) => node.arguments.length <= i || (node.arguments.length === i + 1 && node.arguments[i].value === 0);
      const own = isIdent(node.callee) ? fileFunctions.get(node.callee.name) : null;
      if ((isIdent(node.callee, 'text') || isIdent(node.callee, 'innerText')) && !(own && own.params.length < 2)) {
        const sel = isDoc(node.arguments[0]) ? constStr(node.arguments[1], vars) : null;
        return sel !== null && first(2) ? plain({ kind: 'selector', selector: sel, attribute: '' }) : null;
      }
      if (isIdent(node.callee, 'attr') && !(own && own.params.length < 3)) {
        const sel = isDoc(node.arguments[0]) ? constStr(node.arguments[1], vars) : null;
        const a = constStr(node.arguments[2], vars);
        return sel !== null && a !== null && first(3) ? plain({ kind: 'selector', selector: sel, attribute: a }) : null;
      }
      // getTextWithout(doc, 'sel', 'exclude')
      if (isIdent(node.callee, 'getTextWithout')) {
        const selector = str(node.arguments[1]);
        const exclude = str(node.arguments[2]);
        return selector !== null && exclude !== null ? plain({ kind: 'selector', selector, attribute: '', exclude }) : null;
      }
      // getValueByLabel(doc, 'Dato')
      if (isIdent(node.callee, 'getValueByLabel')) {
        const label = str(node.arguments[1]);
        return label !== null ? plain({ kind: 'label', label }) : null;
      }
      // getJSONLD(doc, 'author.name')
      if (isIdent(node.callee, 'getJSONLD')) {
        const path = str(node.arguments[1]);
        return path !== null ? plain({ kind: 'jsonld', path }) : null;
      }
      // formatDate(x, 'nb')
      if (isIdent(node.callee, 'formatDate')) {
        const locale = str(node.arguments[1]);
        return locale === 'nb' || locale === 'en' ? withT(recurse(node.arguments[0]), { kind: 'formatDate', locale }) : null;
      }
      // fillTemplate('Lov {dato} …', { dato: …, … })
      if (isIdent(node.callee, 'fillTemplate')) {
        const template = str(node.arguments[0]);
        const obj = node.arguments[1];
        if (template === null || obj?.type !== 'ObjectExpression') return null;
        const parts: TemplatePart[] = [];
        for (const p of obj.properties) {
          const name = p.key?.type === 'Identifier' ? p.key.name : p.key?.type === 'Literal' ? String(p.key.value) : null;
          const value = p.type === 'Property' && !p.computed ? parseValue(p.value, vars, depth + 1) : null;
          if (name === null || !value) return null;
          parts.push({ name, ...value });
        }
        return plain({ kind: 'template', template, parts });
      }
      const m = methodCall(node);
      if (m === 'trim' && !zu) return recurse(node.callee.object);
      if (m === 'getAttribute') {
        const sel = elementSelector(node.callee.object, vars);
        const attribute = constStr(node.arguments[0], vars);
        if (sel && attribute) return plain({ kind: 'selector', selector: sel, attribute });
      }
      if (m === 'replace') {
        // The clean-up replaces every match, so a pattern without `g` must be able to match only once
        const once = regexWith(node.arguments[0], '');
        const pattern = regexWith(node.arguments[0], 'g') ?? (once !== null && !once.includes('|') && /^\^|(^|[^\\])\$$/.test(once) ? once : null);
        const replacement = str(node.arguments[1]);
        if (pattern !== null && replacement !== null) {
          return withT(recurse(node.callee.object), { kind: 'replace', pattern, replacement });
        }
      }
      // `date.slice(0, 10)`
      if (m && ['slice', 'substr', 'substring'].includes(m) && node.arguments[0]?.value === 0) {
        const n = node.arguments[1]?.value;
        if (Number.isInteger(n) && n > 0) return withT(recurse(node.callee.object), { kind: 'regex', pattern: `^.{0,${n}}` });
      }
      // Array.from(doc.querySelectorAll('sel'), el => …).filter(Boolean).join('sep')
      if (m === 'join') {
        const list = mappedList(node.callee.object, vars);
        const join = str(node.arguments[0]);
        if (list && list.attribute !== null && join !== null) return plain({ kind: 'selector', selector: list.selector, attribute: list.attribute, all: true, join });
      }
      // A helper in the file that only computes a value: `getMeta(doc, 'DC.Title')`
      const inlined = inlineCall(node, vars);
      return inlined ? parseValue(inlined, new Map(), depth + 1) : null;
    }
    default:
      return null;
  }
}

/** `ld.author.name`, where `ld` is the parsed JSON-LD of the page → `author.name` */
function jsonLdPath(n: Node, vars: Vars): string | null {
  const path: string[] = [];
  n = unwrapChain(n);
  while (n?.type === 'MemberExpression' && !n.computed) {
    path.unshift(n.property.name);
    n = unwrapChain(n.object);
  }
  if (isIdent(n) && vars.has(n.name)) n = unwrapChain(vars.get(n.name));
  if (!path.length || methodCall(n) !== 'parse' || !isIdent(n.callee.object, 'JSON')) return null;
  const from = parseValue(n.arguments[0], vars);
  return from?.source.kind === 'selector' && !from.source.attribute && /^script\[type=["']?application\/ld\+json["']?\]$/.test(from.source.selector) ? path.join('.') : null;
}

/** `${a}, ${b}` as a template source. */
function templateOf(texts: string[], values: (Parsed | null)[]): Parsed | null {
  if (values.some((v) => !v || v.source.kind === 'template') || texts.some((x) => /[[\]{}]/.test(x))) return null;
  const parts = values.map((v, i): TemplatePart => ({ name: `v${i + 1}`, ...v! }));
  return plain({ kind: 'template', template: texts[0] + parts.map((p, i) => `{${p.name}}${texts[i + 1]}`).join(''), parts });
}

/**
 * A list read from elements: the elements themselves (`attribute` null), or a value from each,
 * e.g. `Array.from(doc.querySelectorAll('.x')).map(el => el.textContent).filter(Boolean)`.
 */
function mappedList(n: Node, vars: Vars, depth = 0): { selector: string; attribute: string | null } | null {
  n = unwrapChain(n);
  if (!n || depth > 8) return null;
  if (isIdent(n) && vars.has(n.name)) return mappedList(vars.get(n.name), vars, depth + 1);
  const selector = elementList(n, vars);
  if (selector !== null) return { selector, attribute: null };
  const m = methodCall(n);
  if (m === 'filter' && isIdent(n.arguments[0], 'Boolean')) {
    const inner = mappedList(n.callee.object, vars, depth + 1);
    return inner?.attribute != null ? inner : null;
  }
  const from = m === 'from' && isIdent(n.callee.object, 'Array') && n.arguments.length === 2;
  if (from || m === 'map') {
    const sel = elementList(from ? n.arguments[0] : n.callee.object, vars);
    const fn = n.arguments[from ? 1 : 0];
    const param = fn?.params?.[0]?.name;
    const attribute = sel !== null && param && fn.body.type !== 'BlockStatement' ? elementAttribute(fn.body, (x) => isIdent(x, param)) : null;
    return attribute !== null ? { selector: sel!, attribute } : null;
  }
  const inlined = inlineCall(n, vars);
  return inlined ? mappedList(inlined, new Map(), depth + 1) : null;
}

// ---------------------------------------------------------------------------

/** Name of the variable holding the item: `item`, `newItem`, EM handler's 2nd param ... */
function isItemObject(n: Node, itemNames: Set<string>): boolean {
  return isIdent(n) && itemNames.has(n.name);
}

const IGNORED_ITEM_PROPS = new Set(['complete', 'creators', 'tags', 'notes', 'attachments', 'seeAlso', 'itemType', 'itemID']);
const HELPERS = ['getVariant', 'getValueByLabel', 'getTextWithout', 'fillTemplate', 'formatDate', 'getJSONLD'];
const KNOWN_FUNCTIONS = ['detectWeb', 'doWeb', 'getSearchResults', 'scrape', ...HELPERS];

interface Rules {
  /** variant key → rule id */
  byKey: Map<string, string>;
  /** variant key → item type */
  types: Map<string, string>;
}

/** Returns true when every recognisable part of the code was mapped. */
function analyzeCode(code: string, spec: TranslatorSpec, warnings: string[], info: CodeInfo): boolean {
  let ast: Node;
  try {
    ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
  } catch (e) {
    warnings.push(`syntaxError:${(e as Error).message}`);
    return false;
  }
  let complete = true;
  const unknown = (key: string) => {
    if (!warnings.includes(key)) warnings.push(key);
    complete = false;
  };

  const functions = new Map<string, Node>();
  for (const stmt of ast.body) {
    if (stmt.type === 'FunctionDeclaration' && stmt.id) functions.set(stmt.id.name, stmt);
  }
  fileFunctions = new Map([...functions].filter(([n]) => !KNOWN_FUNCTIONS.includes(n)));
  // Helpers that only compute a value are followed where they are used (see inlineCall)
  const isPolyfill = (n: string) => (n === 'text' || n === 'attr') && functions.get(n).params.length >= 2;
  const extra = [...fileFunctions.keys()].filter((n) => !isPolyfill(n) && !helperBody(functions.get(n)));
  if (extra.length) unknown(`extraFunctions:${extra.join(', ')}`);
  const block = (kind: CustomBlock['kind'], node: Node, label = '') => {
    if (!info.blocks.some((b) => b.start === node.start && b.kind === kind)) info.blocks.push({ kind, label, start: node.start, end: node.end });
  };
  for (const n of extra) block('function', functions.get(n), n);
  const link = (l: CodeLink) => info.links.push(l);

  // --- type rules: `var ITEM_TYPES = {…}` + `function getVariant(doc, url)`; lookup tables
  let itemTypesDecl: Node = null;
  tables = new Map();
  for (const stmt of ast.body) {
    if (stmt.type === 'FunctionDeclaration' || stmt.type === 'EmptyStatement') continue;
    const d = stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1 ? stmt.declarations[0] : null;
    if (d && isIdent(d.id, 'ITEM_TYPES') && d.init?.type === 'ObjectExpression' && functions.has('getVariant')) {
      itemTypesDecl = d.init;
      continue;
    }
    const entries = d && isIdent(d.id) ? tableEntries(d.init) : null;
    if (entries) {
      tables.set(d.id.name, entries);
      continue;
    }
    unknown('topLevelCode');
    block('topLevel', stmt);
  }
  const rules: Rules = { byKey: new Map(), types: new Map() };
  if (itemTypesDecl) analyzeVariants(itemTypesDecl, functions.get('getVariant'), spec, rules, unknown);
  else if (functions.has('getVariant')) unknown('typeRules');
  if (itemTypesDecl && !rules.types.has(DEFAULT_VARIANT)) {
    // Without a default variant, the type for unmatched pages is the `|| 'type'` fallback in scrape
    simple(ast, {
      LogicalExpression(n: Node) {
        if (n.left?.type === 'MemberExpression' && isIdent(n.left.object, 'ITEM_TYPES') && str(n.right)) spec.itemType = str(n.right)!;
      },
    });
  }

  spec.useEM = code.includes(EM_TRANSLATOR_ID);
  analyzeRequests(ast, functions, unknown);
  if (/loadTranslator\(\s*['"](?:import|search)['"]/.test(code)) unknown('otherTranslators');

  // --- item type (single-type translators)
  if (!spec.typeRules.length) {
    const itemTypes: string[] = [];
    const detectReturns: string[] = [];
    let typeNodes: Node[] = [];
    let dynamic = false;
    /** Every type an expression can give: `'x'`, `a ? 'x' : 'y'`, `type || 'x'`. */
    const typesIn = (n: Node, out: string[]) => {
      if (n?.type === 'ConditionalExpression') {
        typesIn(n.consequent, out);
        typesIn(n.alternate, out);
      } else if (n?.type === 'LogicalExpression') {
        dynamic = true;
        typesIn(n.right, out);
      } else if (str(n) !== null) {
        if (isItemType(str(n)!)) {
          out.push(str(n)!);
          typeNodes.push(n);
        }
      } else if (n && !EMPTY(n)) dynamic = true;
    };
    simple(ast, {
      NewExpression(n: Node) {
        const callee = n.callee;
        if (callee.type === 'MemberExpression' && ['Zotero', 'Z'].includes(callee.object.name) && callee.property.name === 'Item') typesIn(n.arguments[0], itemTypes);
      },
      AssignmentExpression(n: Node) {
        if (n.left.type === 'MemberExpression' && n.left.property?.name === 'itemType') typesIn(n.right, itemTypes);
      },
    });
    const detectFnForTypes = functions.get('detectWeb');
    if (detectFnForTypes) {
      const before = dynamic;
      simple(detectFnForTypes, { ReturnStatement(n: Node) { typesIn(n.argument, detectReturns); } });
      // `return getType(doc)` only matters when the type of the item is not known otherwise
      if (itemTypes.length) dynamic = before;
    }
    const typeCandidates = [...new Set([...itemTypes, ...detectReturns])];
    spec.itemType = typeCandidates[0] ?? 'webpage';
    info.types = typeCandidates;
    if (typeCandidates.length > 1 || (dynamic && typeCandidates.length !== 1)) unknown('multipleItemTypes');
    if (typeCandidates.length === 1 && !dynamic) for (const n of typeNodes) link({ id: 'itemType', kind: 'itemType', start: n.start, end: n.end });
  } else info.types = [...new Set([...spec.typeRules.map((r) => r.itemType), ...(spec.ruleFallback === 'default' ? [spec.itemType] : [])])];

  // --- detection
  const detectFn = functions.get('detectWeb');
  if (detectFn) analyzeDetect(detectFn, spec, unknown, link, (n) => block('detection', n));

  // --- multiple
  const gsr = functions.get('getSearchResults');
  if (gsr) {
    let rowSelector: string | null = null;
    let calls = 0;
    ancestor(gsr, {
      CallExpression(n: Node, _state: unknown, ancestors: Node[]) {
        const vars = scopeVars(ancestors);
        const sel = querySelectorArg(n, 'querySelectorAll', vars) ?? (zuCall(n) === 'xpath' || methodCall(n)?.startsWith('getElementsBy') ? elementList(n, vars) : null);
        if (sel === null) return;
        calls++;
        if (rowSelector !== null) return;
        rowSelector = sel;
        const arg = n.arguments[0];
        if (methodCall(n) === 'querySelectorAll' && str(arg) !== null) link({ id: 'rowSelector', kind: 'rowSelector', start: arg.start, end: arg.end });
      },
    });
    if (calls > 1) info.links = info.links.filter((l) => l.kind !== 'rowSelector');
    // Links in the rows, or rows with the link and title inside
    if (rowSelector) spec.multiple = { enabled: true, rowSelector };
    else {
      unknown('searchResults');
      block('searchResults', gsr);
    }
  }

  // --- fields, creators, tags, attachments (in any function except detect/search/helpers)
  const itemNames = new Set(['item', 'newItem']);
  const fields: (FieldMapping & { parent: Node })[] = [];
  let hasTags = false;
  spec.attachments = { snapshot: false, files: [] };
  let snapshotFilteredOut = false;
  /** Rule ids of the `if (variant == …)` blocks around a node. */
  const rulesAround = (ancestors: Node[]): string[] => {
    for (let i = ancestors.length - 1; i >= 0; i--) {
      const keys = variantGuardKeys(ancestors[i]);
      if (keys) return keys.map((k) => rules.byKey.get(k) ?? k);
    }
    return [];
  };
  const variantTypes = (ruleIds: string[]): string[] => {
    if (!spec.typeRules.length) return [spec.itemType];
    const all = [...spec.typeRules.map((r) => r.itemType), ...(spec.ruleFallback === 'default' ? [spec.itemType] : [])];
    if (!ruleIds.length) return all;
    return ruleIds.map((id) => (id === DEFAULT_VARIANT ? spec.itemType : spec.typeRules.find((r) => r.id === id)?.itemType ?? spec.itemType));
  };

  /** The item type is not known: a field is accepted when any type has it. */
  const looseTypes = !spec.typeRules.length && !info.types.length;

  for (const [name, fn] of functions) {
    if (['detectWeb', 'getSearchResults', ...HELPERS].includes(name)) continue;
    simple(fn, {
      VariableDeclarator(n: Node) {
        const c = n.init?.type === 'NewExpression' ? n.init.callee : null;
        if (isIdent(n.id) && c?.type === 'MemberExpression' && ['Zotero', 'Z'].includes(c.object.name) && c.property.name === 'Item') itemNames.add(n.id.name);
      },
      CallExpression(n: Node) {
        if (methodCall(n) === 'setHandler' && str(n.arguments[0]) === 'itemDone') {
          const p = n.arguments[1]?.params?.[1];
          if (isIdent(p)) itemNames.add(p.name);
        }
      },
    });
  }

  /** Links a creator, tag, note or attachment to its statement, or locks it when more happens there. */
  const linkList = (id: string, kind: CodeLink['kind'], n: Node, ancestors: Node[]) => {
    const stmt = listStatement(n, ancestors, itemNames);
    if (stmt) link({ id, kind, start: stmt.start, end: stmt.end, stmt: [stmt.start, stmt.end], ...place(n, ancestors) });
    else {
      info.locked.push(id);
      block(kind as CustomBlock['kind'], outerStatement(n, ancestors));
    }
  };
  const place = (n: Node, ancestors: Node[]) => {
    const item = [...identifiers(n)].find((x) => itemNames.has(x)) ?? 'item';
    return { item, hasUrl: inScope('url', ancestors), context: branchContext(n, ancestors).text(code) };
  };

  for (const [name, fn] of functions) {
    if (['detectWeb', 'getSearchResults', ...HELPERS].includes(name)) continue;

    ancestor(fn, {
      AssignmentExpression(n: Node, _state: unknown, ancestors: Node[]) {
        const left = n.left;
        if (left.type !== 'MemberExpression' || !isItemObject(left.object, itemNames)) return;
        if (left.computed) {
          unknown('customCode');
          return block('custom', outerStatement(n, ancestors));
        }
        const prop = left.property.name;
        if (['attachments', 'creators', 'tags', 'notes'].includes(prop)) {
          const text = code.slice(n.right.start, n.right.end);
          if (n.right.type === 'ArrayExpression' && !n.right.elements.length) return;
          if (prop === 'attachments' && methodCall(n.right) === 'filter' && /Snapshot|application\/pdf/.test(text)) {
            if (/Snapshot/.test(text)) snapshotFilteredOut = true;
            return;
          }
          const list = prop === 'tags' && !hasTags ? mappedList(n.right, scopeVars(ancestors)) : null;
          if (list && list.attribute !== null && !branchContext(n, ancestors).conditional) {
            hasTags = true;
            spec.tags = newTagConfig({ selector: list.selector, attribute: list.attribute });
            info.locked.push('tags');
            return block('tags', outerStatement(n, ancestors));
          }
          unknown(prop);
          return block(prop as CustomBlock['kind'], outerStatement(n, ancestors));
        }
        if (IGNORED_ITEM_PROPS.has(prop)) return;
        const statement = outerStatement(n, ancestors);
        const custom = (warning: string) => {
          unknown(`${warning}:${prop}`);
          block('field', statement, prop);
        };
        if (n.operator !== '=') return custom('unrecognizedValue');
        const ruleIds = rulesAround(ancestors);
        const types = info.types.length > 1 && !spec.typeRules.length ? info.types : variantTypes(ruleIds);
        // Keep the name if it is valid for one of the types; otherwise map a base field
        const field = types.some((t) => resolveField(t, prop) === prop) || (looseTypes && allItemTypes().some((t) => resolveField(t.id, prop) === prop))
          ? prop
          : (types.map((t) => resolveField(t, prop)).find(Boolean) ?? null);
        if (!field) return custom('unknownField');
        const vars = scopeVars(ancestors);
        // `item.title = <value> || item.title` keeps what is there when the value is empty
        let right = n.right;
        if (right.type === 'LogicalExpression' && right.operator === '||' && sameNode(right.right, left)) right = right.left;
        const value = parseValue(right, vars);
        if (!value) return custom('unrecognizedValue');
        const condition = conditionAround(ancestors, vars);
        if (condition === null) return custom('unrecognizedValue');
        const branch = branchContext(n, ancestors);
        if (branch.conditional && !condition) unknown('conditionalCode');
        // A later assignment to the same field in the same block replaces the earlier one
        const parent = branch.block;
        const same = fields.findIndex((f) => f.field === field && f.parent === parent && f.rules.join() === ruleIds.join() && !f.condition && !condition);
        const mapping = { id: uid(), field, ...value, rules: ruleIds, ...(condition ? { condition } : {}), parent };
        if (same === -1) fields.push(mapping);
        else {
          const old = info.links.find((l) => l.id === fields[same].id);
          if (old) {
            info.links.splice(info.links.indexOf(old), 1);
            info.blocks.push({ kind: 'field', label: prop, start: old.stmt?.[0] ?? old.start, end: old.stmt?.[1] ?? old.end });
          }
          fields[same] = mapping;
        }
        const stmt = removableStatement(n, ancestors);
        link({ id: mapping.id, kind: 'field', start: right.start, end: right.end, ...(stmt ? { stmt: [stmt.start, stmt.end] as [number, number] } : {}), ...place(n, ancestors) });
      },
      UnaryExpression(n: Node, _state: unknown, ancestors: Node[]) {
        const target = n.operator === 'delete' ? n.argument : null;
        if (target?.type !== 'MemberExpression' || !isItemObject(target.object, itemNames)) return;
        unknown('customCode');
        block('custom', outerStatement(n, ancestors));
      },
      CallExpression(n: Node, _state: unknown, ancestors: Node[]) {
        // The item is handed to other code, which can change it
        if (n.arguments.some((a: Node) => isItemObject(a, itemNames)) && !(isIdent(n.callee) && KNOWN_FUNCTIONS.includes(n.callee.name))) {
          unknown('customCode');
          return block('custom', outerStatement(n, ancestors));
        }
        if (methodCall(n) !== 'push') return;
        const target = n.callee.object;
        if (target.type !== 'MemberExpression' || !isItemObject(target.object, itemNames)) return;
        const list = target.property.name;
        const arg = n.arguments[0];
        const ruleIds = rulesAround(ancestors);
        const before = warnings.length;
        const custom = () => {
          unknown(list);
          block(list, outerStatement(n, ancestors));
        };
        if (!['creators', 'tags', 'notes', 'attachments'].includes(list)) return;
        if (n.arguments.length !== 1) return custom();
        if (list === 'creators') {
          const c = parseCreatorPush(arg, ancestors);
          if (!c) return custom();
          spec.creators.push({ ...c, rules: ruleIds });
          linkList(c.id, 'creators', n, ancestors);
        } else if (list === 'tags') {
          const tags = hasTags ? null : parseListPush(arg?.type === 'ObjectExpression' && arg.properties.length === 1 ? propOf(arg, 'tag') : arg, ancestors);
          if (!tags) return custom();
          hasTags = true;
          spec.tags = newTagConfig(tags);
          linkList('tags', 'tags', n, ancestors);
        } else if (list === 'attachments') {
          const file = parseAttachment(arg, ancestors, scopeVars(ancestors), ruleIds);
          if (!file) return custom();
          if (file === 'snapshot') spec.attachments.snapshot = true;
          else spec.attachments.files.push(file);
          linkList(file === 'snapshot' ? 'snapshot' : file.id, 'attachments', n, ancestors);
        } else {
          const note = parseNotePush(arg, scopeVars(ancestors));
          if (!note) return custom();
          const id = uid();
          spec.notes.push({ id, ...note, rules: ruleIds });
          linkList(id, 'notes', n, ancestors);
        }
        if (warnings.length === before && branchContext(n, ancestors).conditional) unknown('conditionalCode');
      },
    });
  }

  // The generator adds `item.url = url` itself when scraping without EM
  spec.fields = fields
    .map(({ parent: _parent, ...f }) => f)
    .filter((f) => !(!spec.useEM && f.field === 'url' && f.source.kind === 'url' && !f.fallbacks.length && !f.transforms.length && !f.rules.length));
  if (spec.useEM) spec.attachments.snapshot = !snapshotFilteredOut;
  // Dedupe creators (a loop may push in two branches)
  const creatorKey = (c: CreatorMapping) => JSON.stringify([c.from, c.selector, c.value, c.creatorType, c.rules]);
  spec.creators = spec.creators.filter((c, i, all) => all.findIndex((o) => creatorKey(o) === creatorKey(c)) === i);
  const ids = new Set(['itemType', 'tags', 'snapshot', 'detectUrl', 'detectSelector', 'rowSelector', ...spec.fields.map((f) => f.id), ...spec.creators.map((c) => c.id), ...spec.notes.map((x) => x.id), ...spec.attachments.files.map((f) => f.id)]);
  info.links = info.links.filter((l) => ids.has(l.id));
  info.insert = insertionPoint(functions, itemNames, info.links);
  info.blocks.sort((a, b) => a.start - b.start);
  return complete;
}

/** Where new statements go: right before `item.complete()`, in the function with most of the settings. */
function insertionPoint(functions: Map<string, Node>, itemNames: Set<string>, links: CodeLink[]): CodeInfo['insert'] {
  let best: { score: number; insert: NonNullable<CodeInfo['insert']> } | null = null;
  for (const fn of functions.values()) {
    ancestor(fn, {
      CallExpression(n: Node, _state: unknown, ancestors: Node[]) {
        if (methodCall(n) !== 'complete' || !isItemObject(n.callee.object, itemNames) || !inScope('doc', ancestors)) return;
        const stmt = ancestors[ancestors.length - 2];
        if (stmt?.type !== 'ExpressionStatement' || ancestors[ancestors.length - 3]?.type !== 'BlockStatement') return;
        const score = links.filter((l) => l.start > fn.start && l.end < fn.end).length;
        if (!best || score > best.score) best = { score, insert: { pos: stmt.start, item: n.callee.object.name, hasUrl: inScope('url', ancestors) } };
      },
    });
  }
  return (best as { insert: NonNullable<CodeInfo['insert']> } | null)?.insert ?? null;
}

/** Whether a function around the node has a parameter, or a block around it a variable, of this name. */
function inScope(name: string, ancestors: Node[]): boolean {
  return ancestors.some((a) => {
    if (a.type.includes('Function')) return a.params.some((p: Node) => isIdent(p, name) || isIdent(p.left, name));
    if (a.type === 'ForOfStatement') return isIdent(a.left?.declarations?.[0]?.id, name);
    if (a.type !== 'BlockStatement') return false;
    return a.body.some((s: Node) => s.type === 'VariableDeclaration' && s.start < ancestors[ancestors.length - 1].start && s.declarations.some((d: Node) => isIdent(d.id, name)));
  });
}

/** HTTP requests and XPath the settings can't express; opening the selected results is not one of them. */
function analyzeRequests(ast: Node, functions: Map<string, Node>, unknown: (k: string) => void) {
  /** Functions called with the page itself, like `scrape(doc, url)`. */
  const pageFunctions = new Set<string>();
  simple(ast, {
    CallExpression(n: Node) {
      if (isIdent(n.callee) && functions.has(n.callee.name) && isDoc(n.arguments[0])) pageFunctions.add(n.callee.name);
    },
  });
  ancestor(ast, {
    CallExpression(n: Node, _state: unknown, ancestors: Node[]) {
      const name = isIdent(n.callee) ? n.callee.name : (zuCall(n) ?? '');
      if (name === 'processDocuments') {
        const [urls, fn] = n.arguments;
        const opensResults = isIdent(fn) && pageFunctions.has(fn.name) && (isIdent(urls) || methodCall(urls) === 'keys');
        if (!opensResults) unknown('httpRequests');
      } else if (name === 'requestDocument') {
        const outer = ancestors.filter((a) => a.type !== 'AwaitExpression');
        const caller = outer[outer.length - 2];
        const opensResults = caller?.type === 'CallExpression' && isIdent(caller.callee) && pageFunctions.has(caller.callee.name) && isIdent(n.arguments[0]);
        if (!opensResults) unknown('httpRequests');
      } else if (/^(request(Text|JSON)?|doGet|doPost|doHead|retrieveDocument)$/.test(name)) unknown('httpRequests');
      if (['xpath', 'xpathText'].includes(name) && !xpathToSelector(constStr(n.arguments[1]) ?? '')) unknown('xpath');
      if (methodCall(n) === 'evaluate') unknown('xpath');
    },
  });
}

/** The nearest whole statement around a node. */
function outerStatement(n: Node, ancestors: Node[]): Node {
  for (let i = ancestors.length - 1; i >= 0; i--) if (/Statement$|Declaration$/.test(ancestors[i].type)) return ancestors[i];
  return n;
}

/** The statement to delete when an expression goes away; null when it is part of something larger. */
function removableStatement(n: Node, ancestors: Node[], widen: (test: Node) => boolean = () => true): Node | null {
  let i = ancestors.length - 1;
  if (ancestors[i] === n) i--;
  let stmt = ancestors[i];
  if (stmt?.type !== 'ExpressionStatement' || stmt.expression !== n) return null;
  // `if (x) item.y = x;` and `if (x) { item.y = x; }` go away as a whole
  for (;;) {
    let parent = ancestors[--i];
    if (parent?.type === 'BlockStatement' && parent.body.length === 1 && ancestors[i - 1]?.type === 'IfStatement') {
      const outer = ancestors[i - 1];
      if (outer.alternate || !widen(outer.test)) return stmt;
      parent = outer;
      i--;
    } else if (['BlockStatement', 'Program', 'SwitchCase'].includes(parent?.type)) return stmt;
    if (parent?.type !== 'IfStatement' || parent.alternate || !widen(parent.test)) return null;
    stmt = parent;
  }
}

/** Tests that only check that something is there: `x`, `!x`, `x.length`, `seen.has(x)`, `doc.querySelector(…)`. */
function existenceTest(t: Node): boolean {
  t = unwrapChain(t);
  if (t.type === 'UnaryExpression' && t.operator === '!') return existenceTest(t.argument);
  if (t.type === 'LogicalExpression') return existenceTest(t.left) && existenceTest(t.right);
  if (t.type === 'BinaryExpression') return t.left.type === 'MemberExpression' && t.left.property.name === 'length' && t.right.type === 'Literal' && t.right.value === 0 && ['>', '!=', '!=='].includes(t.operator);
  if (t.type === 'MemberExpression') return !t.computed || existenceTest(t.object);
  return isIdent(t) || ['has', 'querySelector'].includes(methodCall(t) ?? '');
}

/**
 * The branch a node is in. `conditional`: it only runs under a condition the settings
 * don't show. A check that the value is there (`if (x) item.y = x`) does not count.
 */
function branchContext(n: Node, ancestors: Node[]): { conditional: boolean; block: Node; text: (code: string) => string } {
  const used = identifiers(n);
  let conditional = false;
  let first: Node = null;
  let block: Node = null;
  for (let i = ancestors.length - 2; i >= 0; i--) {
    const a = ancestors[i];
    const child = ancestors[i + 1];
    if (a.type === 'IfStatement' && child !== a.test) {
      if (variantGuardKeys(a) || isIdent(a.test, 'variant')) {
        block ??= child;
        continue;
      }
      const guard = child === a.consequent && existenceTest(a.test) && [...identifiers(a.test)].every((x) => used.has(x));
      if (!guard) {
        conditional = true;
        first ??= a;
        block ??= child;
      }
    } else if (['ConditionalExpression', 'LogicalExpression', 'SwitchCase', 'CatchClause', 'WhileStatement', 'ForInStatement'].includes(a.type)) {
      conditional = true;
      first ??= a;
      block ??= child;
    } else if (a.type.includes('Function') && !methodCall(ancestors[i - 1])) break;
  }
  return {
    conditional,
    block: block ?? ancestors[0],
    text: (code) => (first?.type === 'IfStatement' ? `if (${code.slice(first.test.start, first.test.end)})${ancestors[ancestors.indexOf(first) + 1] === first.alternate ? ' … else' : ''}` : ''),
  };
}

/** `variant == 'nou'` / `['a', 'b'].includes(variant)` → keys; otherwise null. */
function variantGuardKeys(n: Node): string[] | null {
  if (n?.type !== 'IfStatement') return null;
  const t = n.test;
  if (t.type === 'BinaryExpression' && ['==', '==='].includes(t.operator) && isIdent(t.left, 'variant') && str(t.right) !== null) {
    return [str(t.right)!];
  }
  if (methodCall(t) === 'includes' && isIdent(t.arguments[0], 'variant') && t.callee.object.type === 'ArrayExpression') {
    const keys = t.callee.object.elements.map(str);
    return keys.every((k: string | null) => k !== null) ? keys : null;
  }
  return null;
}

/**
 * The condition of a conditional field: the nearest `if (/re/i.test(<value>))` (or `!…`)
 * around the assignment, inside any type rule block. undefined = none; null = an `if`
 * of that form whose value is not recognised.
 */
function conditionAround(ancestors: Node[], vars: Vars): FieldCondition | undefined | null {
  for (let i = ancestors.length - 2; i >= 0; i--) {
    const a = ancestors[i];
    if (a.type.includes('Function')) return undefined;
    if (a.type !== 'IfStatement' || a.alternate) continue;
    if (variantGuardKeys(a)) return undefined;
    let test = a.test;
    let negate = false;
    if (test.type === 'UnaryExpression' && test.operator === '!') {
      negate = true;
      test = test.argument;
    }
    if (methodCall(test) !== 'test') continue;
    const regex = test.callee.object;
    if (!(regex?.type === 'Literal' && regex.regex?.flags === 'i')) continue;
    const value = parseValue(test.arguments[0], vars);
    if (!value || value.fallbacks.length || value.transforms.length) return null;
    return { source: value.source, pattern: regexOf(regex)!, negate };
  }
  return undefined;
}

/** Reads `var ITEM_TYPES = {…}` and `getVariant()` into type rules. */
function analyzeVariants(typesObj: Node, fn: Node, spec: TranslatorSpec, rules: Rules, unknown: (k: string) => void) {
  for (const p of typesObj.properties) {
    const key = p.key?.name ?? p.key?.value;
    const type = str(p.value);
    if (key && type) rules.types.set(key, type);
  }
  spec.itemType = rules.types.get(DEFAULT_VARIANT) ?? spec.itemType;
  spec.ruleFallback = 'none';
  const vars: Vars = new Map();
  for (const stmt of fn.body.body) {
    if (stmt.type === 'ReturnStatement') {
      if (str(stmt.argument) === DEFAULT_VARIANT) spec.ruleFallback = 'default';
      continue;
    }
    const ret = stmt.type === 'IfStatement' ? (stmt.consequent.type === 'BlockStatement' ? stmt.consequent.body[0] : stmt.consequent) : null;
    const key = ret?.type === 'ReturnStatement' ? str(ret.argument) : null;
    const condition = key ? parseCondition(stmt.test, vars) : null;
    if (!key || !condition) {
      unknown('typeRules');
      continue;
    }
    const id = uid();
    rules.byKey.set(key, id);
    spec.typeRules.push({ id, name: key, itemType: rules.types.get(key) ?? spec.itemType, condition });
  }
  rules.byKey.set(DEFAULT_VARIANT, DEFAULT_VARIANT);
}

function parseCondition(test: Node, vars: Vars): RuleCondition | null {
  const call = unwrapChain(test);
  if (methodCall(call) === 'test') {
    const pattern = regexOf(call.callee.object);
    if (pattern === null) return null;
    if (isIdent(call.arguments[0], 'url')) return { kind: 'url', pattern };
    const value = parseValue(call.arguments[0], vars);
    if (value && !value.transforms.length && !value.fallbacks.length) return { kind: 'value', source: value.source, pattern };
    return null;
  }
  const sel = querySelectorArg(call, 'querySelector');
  if (sel) return { kind: 'exists', selector: sel };
  return null;
}

/**
 * Variables visible at a node, resolved lexically: declarations and `x = f(x)`
 * reassignments in the enclosing blocks, up to the statement containing the node.
 * A variable that is set in a branch or loop on the way has an unknown value.
 */
function scopeVars(ancestors: Node[]): Vars {
  const vars: Vars = new Map();
  const forget = (n: Node) => {
    const { assigned, declared } = variablesSet(n);
    for (const name of assigned) if (!declared.has(name)) vars.set(name, UNKNOWN);
  };
  for (let i = 0; i < ancestors.length - 1; i++) {
    const block = ancestors[i];
    if (/^(For|While|DoWhile)/.test(block.type)) forget(block);
    if (block.type.includes('Function')) for (const p of block.params) for (const name of identifiers(p)) vars.delete(name);
    if (block.type === 'ForOfStatement' || block.type === 'ForStatement') {
      for (const d of (block.left ?? block.init)?.declarations ?? []) for (const name of identifiers(d.id)) vars.delete(name);
    }
    const body = block.type === 'BlockStatement' || block.type === 'Program' ? block.body : null;
    if (!body) continue;
    const current = ancestors[i + 1];
    for (const stmt of body) {
      if (stmt === current) break;
      if (stmt.type === 'VariableDeclaration') {
        for (const d of stmt.declarations) {
          if (isIdent(d.id)) vars.set(d.id.name, d.init ?? UNKNOWN);
          else for (const name of identifiers(d.id)) vars.set(name, UNKNOWN);
        }
      } else if (stmt.type === 'ExpressionStatement' && stmt.expression.type === 'AssignmentExpression' && isIdent(stmt.expression.left)) {
        const { left, right, operator } = stmt.expression;
        const prev = vars.get(left.name);
        vars.set(left.name, operator !== '=' ? UNKNOWN : prev ? substitute(right, left.name, prev) : right);
      } else {
        // `if (fileURL) fileURL = new URL(fileURL, url).href;`
        const inner = stmt.type === 'IfStatement' && !stmt.alternate && stmt.consequent.type === 'ExpressionStatement' ? stmt.consequent.expression : null;
        if (inner?.type === 'AssignmentExpression' && inner.operator === '=' && isIdent(inner.left) && isIdent(stmt.test, inner.left.name) && vars.has(inner.left.name)) {
          vars.set(inner.left.name, substitute(inner.right, inner.left.name, vars.get(inner.left.name)));
        } else if (!stmt.type.includes('Function')) forget(stmt);
      }
    }
  }
  return vars;
}

/** Variables assigned and declared anywhere inside a statement. */
function variablesSet(n: Node): { assigned: Set<string>; declared: Set<string> } {
  const assigned = new Set<string>();
  const declared = new Set<string>();
  simple(n, {
    AssignmentExpression(a: Node) {
      if (a.left.type !== 'MemberExpression') identifiers(a.left, assigned);
    },
    UpdateExpression(a: Node) {
      if (isIdent(a.argument)) assigned.add(a.argument.name);
    },
    VariableDeclarator(d: Node) {
      identifiers(d.id, declared);
    },
  });
  return { assigned, declared };
}

/** Replaces identifier `name` in `expr` with `prev` (for `x = f(x)` chains). */
function substitute(expr: Node, name: string, prev: Node): Node {
  const clone = structuredClone(expr);
  const visit = (n: Node): Node => {
    if (!n || typeof n !== 'object') return n;
    if (isIdent(n, name)) return prev;
    for (const k of Object.keys(n)) {
      if ((k === 'property' && n.type === 'MemberExpression' && !n.computed) || (k === 'key' && !n.computed)) continue;
      const v = n[k];
      if (Array.isArray(v)) n[k] = v.map(visit);
      else if (v && typeof v === 'object' && typeof v.type === 'string') n[k] = visit(v);
    }
    return n;
  };
  return visit(clone);
}

/** A loop over elements (or values read from them), or over the parts of a split text. */
interface ListLoop {
  /** The loop as a statement */
  stmt: Node;
  body: Node;
  selector?: string;
  /** Set when the loop runs over values read from the elements */
  attribute?: string | null;
  split?: { pattern: string; value: Node };
  /** The loop's current element, value or part */
  isItem: (n: Node) => boolean;
}

/** The loops around a node, outermost first; null when one of them is not understood. */
function loopsAround(ancestors: Node[]): ListLoop[] | null {
  const loops: ListLoop[] = [];
  for (let i = 0; i < ancestors.length - 1; i++) {
    const a = ancestors[i];
    let list: Node = null;
    let isItem: ListLoop['isItem'];
    let stmt = a;
    let body = a.body;
    if (a.type === 'ForOfStatement') {
      const name = a.left?.declarations?.[0]?.id?.name;
      if (!name || a.await) return null;
      list = a.right;
      isItem = (n) => isIdent(n, name);
    } else if (a.type === 'ForStatement') {
      // `for (let i = 0; i < rows.length; i++) … rows[i]`
      const d = a.init?.type === 'VariableDeclaration' ? a.init.declarations[0] : null;
      const t = a.test;
      if (!d || d.init?.value !== 0 || t?.type !== 'BinaryExpression' || t.operator !== '<' || !isIdent(t.left, d.id.name)) return null;
      const length = t.right.type === 'MemberExpression' && t.right.property.name === 'length' ? t.right.object
        : a.init.declarations.find((x: Node) => isIdent(t.right) && isIdent(x.id, t.right.name) && x.init?.property?.name === 'length')?.init.object;
      if (!length || a.update?.type !== 'UpdateExpression' || a.update.operator !== '++') return null;
      list = length;
      isItem = (n) => n?.type === 'MemberExpression' && n.computed && isIdent(n.property, d.id.name) && sameNode(n.object, length);
    } else if (a.type === 'CallExpression' && methodCall(a) === 'forEach' && ancestors[i + 1] === a.arguments[0]) {
      const fn = a.arguments[0];
      const name = fn.params?.[0]?.name;
      if (!name) return null;
      list = a.callee.object;
      isItem = (n) => isIdent(n, name);
      stmt = ancestors[i - 1]?.type === 'ExpressionStatement' ? ancestors[i - 1] : a;
      body = fn.body;
    } else if (/^(ForIn|While|DoWhile)/.test(a.type)) return null;
    if (!list) {
      // Loops outside a callback or function don't repeat what is in it
      if (a.type.includes('Function') && methodCall(ancestors[i - 1]) !== 'forEach') loops.length = 0;
      continue;
    }
    const vars = scopeVars(ancestors.slice(0, i + 1).concat(a));
    let target = unwrapChain(list);
    if (isIdent(target) && vars.has(target.name)) target = unwrapChain(vars.get(target.name));
    if (methodCall(target) === 'split') {
      const sep = target.arguments[0];
      const pattern = regexWith(sep, '', 'i', 'g') ?? (str(sep) ? escapeRegex(str(sep)!) : null);
      if (pattern === null) return null;
      loops.push({ stmt, body, split: { pattern, value: target.callee.object }, isItem: isItem! });
      continue;
    }
    const found = mappedList(list, vars);
    if (!found) return null;
    loops.push({ stmt, body, selector: found.selector, attribute: found.attribute, isItem: isItem! });
  }
  return loops;
}

/**
 * Checks that nothing in a loop skips or picks elements in a way the settings don't show.
 * A filter on the address (`if (!/\.pdf$/i.test(url)) continue`) is returned.
 */
function loopFilter(loop: ListLoop, push: Node): { filter: string; all: boolean } | null {
  let ok = true;
  let filter = '';
  let all = true;
  const contains = (n: Node) => n.start <= push.start && n.end >= push.end;
  simple(loop.body, {
    IfStatement(n: Node) {
      const positive = contains(n.consequent);
      if (n.alternate) ok = false;
      const parts: Node[] = [];
      const flatten = (t: Node, op: string) => {
        if (t.type === 'LogicalExpression' && t.operator === op) {
          flatten(t.left, op);
          flatten(t.right, op);
        } else parts.push(t);
      };
      flatten(n.test, positive ? '&&' : '||');
      for (const p of parts) {
        const test = positive ? p : p.type === 'UnaryExpression' && p.operator === '!' ? p.argument : null;
        const re = test && methodCall(test) === 'test' && isIdent(test.arguments[0]) ? regexWith(test.callee.object, 'i') : null;
        if (re !== null && !filter) filter = re;
        else if (!existenceTest(p)) ok = false;
      }
    },
    SwitchStatement() {
      ok = false;
    },
    BreakStatement() {
      all = false;
    },
  });
  return ok ? { filter, all } : null;
}

/**
 * The whole statement that adds something to a list, when replacing it changes nothing else:
 * the loop (or the push) only touches the item once and sets no variables outside itself.
 */
function listStatement(push: Node, ancestors: Node[], itemNames: Set<string>): Node | null {
  const loops = loopsAround(ancestors);
  if (!loops) return null;
  const stmt = loops.length ? loops[0].stmt : removableStatement(push, ancestors, (test) => {
    // Other conditions stay in the code
    const used = identifiers(push);
    return existenceTest(test) && [...identifiers(test)].every((x) => used.has(x) && !itemNames.has(x));
  });
  if (!stmt || !/Statement$/.test(stmt.type)) return null;
  let uses = 0;
  let leaves = false;
  simple(stmt, {
    Identifier(n: Node) {
      if (itemNames.has(n.name)) uses++;
    },
    AwaitExpression() {
      leaves = true;
    },
    ReturnStatement() {
      leaves = true;
    },
    ThrowStatement() {
      leaves = true;
    },
  });
  const { assigned, declared } = variablesSet(stmt);
  return uses === 1 && !leaves && [...assigned].every((x) => declared.has(x)) ? stmt : null;
}

type ListSource = Pick<TagConfig, 'from' | 'selector' | 'attribute' | 'value' | 'split' | 'transforms'>;

/**
 * Where the names or tags pushed with `nameNode` come from: a loop over elements, or one
 * value, optionally split with `for (let name of <x>.split(/re/))`, and the clean-up
 * applied to each of them.
 */
function parseListPush(nameNode: Node, ancestors: Node[]): ListSource | null {
  const loops = loopsAround(ancestors);
  if (!nameNode || !loops || loops.length > 2) return null;
  const push = ancestors[ancestors.length - 1];
  for (const l of loops) {
    const f = loopFilter(l, push);
    if (!f || f.filter || !f.all) return null;
  }
  const vars = scopeVars(ancestors);
  const splitLoop = loops.find((l) => l.split);
  const elementLoop = loops.find((l) => !l.split);
  if (loops.length === 2 && (loops[0] !== elementLoop || loops[1] !== splitLoop)) return null;
  const split = splitLoop?.split!.pattern ?? '';
  const isEl = (n: Node): boolean => !!elementLoop && (elementLoop.isItem(n) || (isIdent(n) && vars.has(n.name) && !!vars.get(n.name) && elementLoop.isItem(vars.get(n.name))));
  /** What is read from the element: the loop's own value, or an attribute or the text */
  const read = (n: Node): string | null => (elementLoop?.attribute != null ? (isEl(n) ? elementLoop.attribute : null) : elementLoop ? elementAttribute(n, isEl) : null);
  let attribute = '';
  const base = (n: Node) => {
    if (splitLoop) return splitLoop.isItem(n);
    const a = read(n);
    if (a === null) return false;
    attribute = a;
    return true;
  };
  const parsed = parseValue(nameNode, vars, 0, base);
  if (!parsed || parsed.fallbacks.length) return null;
  const fromBase = parsed.source.kind === 'constant' && parsed.source.value === BASE;
  const value: ValueSource = { kind: 'selector', selector: '', attribute: '' };

  if (elementLoop) {
    if (!fromBase) return null;
    if (splitLoop) {
      const a = read(splitLoop.split!.value);
      if (a === null) return null;
      attribute = a;
    }
    return { from: 'elements', selector: elementLoop.selector!, attribute, value, split, transforms: parsed.transforms };
  }
  if (splitLoop) {
    const whole = parseValue(splitLoop.split!.value, vars);
    if (!fromBase || !whole || whole.fallbacks.length || whole.transforms.length) return null;
    return { from: 'value', selector: '', attribute: '', value: whole.source, split, transforms: parsed.transforms };
  }
  if (fromBase) return null;
  return { from: 'value', selector: '', attribute: '', value: parsed.source, split: '', transforms: parsed.transforms };
}

function parseCreatorPush(arg: Node, ancestors: Node[]): Omit<CreatorMapping, 'rules'> | null {
  let creatorType: string | null = null;
  let nameFormat: NameFormat = 'firstLast';
  let nameNode: Node = null;
  if (zuCall(arg) === 'cleanAuthor') {
    creatorType = str(arg.arguments[1]);
    nameNode = arg.arguments[0];
    const comma = arg.arguments[2];
    if (comma?.type === 'Literal' && comma.value === true) nameFormat = 'lastFirst';
    // `name.includes(',')`: decided per name
    else if (comma && !(comma.type === 'Literal' && !comma.value)) return null;
  } else if (arg?.type === 'ObjectExpression') {
    creatorType = str(propOf(arg, 'creatorType'));
    nameNode = propOf(arg, 'lastName');
    if (propOf(arg, 'fieldMode')?.value === 1) nameFormat = 'single';
    else return null;
  }
  if (!creatorType || !nameNode) return null;
  const list = parseListPush(nameNode, ancestors);
  if (!list) return null;
  const { id, ...rest } = newCreator({ creatorType, nameFormat, ...list });
  return { id, ...rest };
}

/** `item.notes.push({ note: '<h2>Title</h2><p>' + ZU.htmlSpecialChars(v).replace(/\n/g, '<br>') + '</p>' })` */
function parseNotePush(arg: Node, vars: Vars): { title: string; source: ValueSource; fallbacks: ValueSource[]; transforms: Transform[] } | null {
  const note = propOf(arg, 'note');
  if (note?.type !== 'BinaryExpression' || str(note.right) !== '</p>' || note.left.type !== 'BinaryExpression') return null;
  const head = str(note.left.left)?.match(/^(?:<h2>(.*)<\/h2>)?<p>$/);
  const call = note.left.right;
  if (!head || methodCall(call) !== 'replace' || zuCall(call.callee.object) !== 'htmlSpecialChars') return null;
  const value = parseValue(call.callee.object.arguments[0], vars);
  if (!value) return null;
  const title = (head[1] ?? '').replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
  return { title, ...value };
}

const KIND_BY_MIME = new Map(
  (Object.entries(FILE_KINDS) as [FileKind, (typeof FILE_KINDS)[FileKind]][])
    .filter(([k, v]) => v.mimeType && k !== 'link')
    .map(([k, v]) => [v.mimeType, k]),
);

function parseAttachment(arg: Node, ancestors: Node[], vars: Vars, rules: string[]): FileAttachment | 'snapshot' | null {
  if (arg?.type !== 'ObjectExpression') return null;
  if (str(propOf(arg, 'title')) === 'Snapshot' || isDoc(propOf(arg, 'document'))) return 'snapshot';
  // `document: otherPage`, `proxy: false` … have no setting
  if (arg.properties.some((p: Node) => !['title', 'url', 'mimeType', 'snapshot'].includes(p.key?.name ?? p.key?.value))) return null;
  const mime = str(propOf(arg, 'mimeType'));
  if (mime === null && propOf(arg, 'mimeType')) return null;
  const snapshotFalse = propOf(arg, 'snapshot')?.value === false;
  const kind: FileKind | undefined = snapshotFalse && mime === 'text/html' ? 'link' : mime ? KIND_BY_MIME.get(mime) : 'other';
  if (!kind) return null;
  const loops = loopsAround(ancestors);
  if (!loops || loops.length > 1) return null;
  const loop = loops[0];

  // Title: 'Fixed' or `ZU.trimInternal(link.textContent) || 'Fallback'`
  const titleNode = propOf(arg, 'title');
  let titleFrom: FileAttachment['titleFrom'] = 'fixed';
  let title = constStr(titleNode, vars);
  const isEl = (n: Node): boolean => !!loop && (loop.isItem(n) || (isIdent(n) && vars.has(n.name) && loop.isItem(vars.get(n.name))));
  if (title === null && loop) {
    const text = titleNode?.type === 'LogicalExpression' && titleNode.operator === '||' ? titleNode.left : titleNode;
    if (elementAttribute(text, isEl) !== '') return null;
    titleFrom = 'text';
    title = text === titleNode ? '' : str(titleNode.right);
  }
  if (title === null) return null;
  if (title === FILE_KINDS[kind].title) title = '';

  const urlNode = propOf(arg, 'url');
  // `for (let link of doc.querySelectorAll(sel)) { let fileURL = link.href; … }`
  if (loop) {
    if (loop.split) return null;
    const init = isIdent(urlNode) && vars.has(urlNode.name) ? vars.get(urlNode.name) : urlNode;
    const attribute = loop.attribute != null ? (isEl(init) ? loop.attribute : null) : elementAttribute(init, isEl);
    const f = loopFilter(loop, ancestors[ancestors.length - 1]);
    if (!attribute || !f) return null;
    return newFileAttachment({ selector: loop.selector!, attribute: attribute === 'href' ? '' : attribute, all: f.all, urlFilter: f.filter, kind, titleFrom, title, rules });
  }
  // `let pdfURL = doc.querySelector(sel)?.href; … push({ url: pdfURL, … })` or an inline expression
  const url = parseValue(urlNode, vars);
  if (url?.source.kind === 'selector' && !url.source.all && !url.fallbacks.length && url.source.attribute && !url.transforms.length) {
    return newFileAttachment({ selector: url.source.selector, attribute: url.source.attribute === 'href' ? '' : url.source.attribute, kind, titleFrom, title, rules });
  }
  return null;
}

/** A condition on the page address as a regex: `/re/.test(url)`, `url.includes('x')`, or several with `||`. */
function urlTest(call: Node): string | null {
  call = unwrapChain(call);
  if (call.type === 'LogicalExpression' && call.operator === '||') {
    const l = urlTest(call.left);
    const r = l === null ? null : urlTest(call.right);
    return r === null ? null : `${l}|${r}`;
  }
  if (methodCall(call) === 'test' && isIdent(call.arguments[0], 'url')) return regexWith(call.callee.object, '');
  if (['includes', 'match'].includes(methodCall(call) ?? '') && isIdent(call.callee.object, 'url')) {
    const s = str(call.arguments[0]);
    // `match('x')` reads the text as a regex
    if (s !== null) return methodCall(call) === 'match' ? s : escapeRegex(s);
    return methodCall(call) === 'match' ? regexWith(call.arguments[0], '', 'g') : null;
  }
  // url.indexOf('x') != -1 / > -1 / >= 0 – only comparisons meaning "contains"
  if (call.type === 'BinaryExpression') {
    const method = methodCall(call.left);
    const minusOne = call.right.type === 'UnaryExpression' && call.right.operator === '-' && call.right.argument.value === 1;
    const contains = (['!=', '!==', '>'].includes(call.operator) && minusOne) || (call.operator === '>=' && call.right.type === 'Literal' && call.right.value === 0);
    if (contains && (method === 'indexOf' || method === 'search') && isIdent(call.left.callee.object, 'url')) {
      const s = str(call.left.arguments[0]);
      if (method === 'search') return regexWith(call.left.arguments[0], '');
      return s === null ? null : escapeRegex(s);
    }
  }
  return null;
}

function analyzeDetect(fn: Node, spec: TranslatorSpec, unknownKey: (k: string) => void, link: (l: CodeLink) => void, block: (n: Node) => void) {
  const unknown = (n: Node) => {
    unknownKey('detectCondition');
    block(n);
  };
  let seen = false;
  // Find the `if (cond) return 'itemType'` branch (or the branch returning ITEM_TYPES[…])
  ancestor(fn, {
    ReturnStatement(n: Node) {
      // `return url.includes('x') ? 'a' : 'b'`, `return getType(doc)`
      let variant = false;
      simple(n, { Identifier(id: Node) { if (['ITEM_TYPES', 'getVariant'].includes(id.name)) variant = true; } });
      if (n.argument && str(n.argument) === null && !EMPTY(n.argument) && !variant) unknown(n);
    },
    IfStatement(n: Node, _state: unknown, ancestors: Node[]) {
      const body = n.consequent.type === 'BlockStatement' ? n.consequent.body : [n.consequent];
      const ret = body[0];
      const value = ret?.type === 'ReturnStatement' ? str(ret.argument) : null;
      let variantBranch = false;
      simple(n.consequent, {
        Identifier(id: Node) {
          if (id.name === 'ITEM_TYPES' || id.name === 'getVariant') variantBranch = true;
        },
      });
      if (isIdent(n.test, 'variant')) return; // `if (variant)` inside the variant branch
      const conds: Node[] = [];
      const flatten = (c: Node) => {
        if (c.type === 'LogicalExpression' && c.operator === '&&') {
          flatten(c.left);
          flatten(c.right);
        } else conds.push(c);
      };
      flatten(n.test);
      const isList = (c: Node) => c.type === 'CallExpression' && isIdent(c.callee, 'getSearchResults');
      if ((!value || value === 'multiple') && !variantBranch) {
        // List pages are recognised by their results; other conditions have no setting
        if (value !== 'multiple' || !conds.every(isList)) unknown(n);
        return;
      }
      if (seen || ancestors.length > 3 + (ancestors[ancestors.length - 2]?.type === 'IfStatement' ? 1 : 0)) return unknown(n);
      seen = true;
      for (const c of conds) {
        if (isList(c)) continue;
        const pattern = urlTest(c);
        if (pattern !== null && !spec.detection.urlPattern) {
          spec.detection.urlPattern = pattern;
          link({ id: 'detectUrl', kind: 'detectUrl', start: c.start, end: c.end });
          continue;
        }
        // doc.querySelector('sel'), or text(doc, 'sel') used as existence check
        const isText = c.type === 'CallExpression' && isIdent(c.callee, 'text') && isDoc(c.arguments[0]) && c.arguments.length === 2;
        const sel = isText ? str(c.arguments[1]) : elementSelector(c, new Map());
        if (sel && !spec.detection.selector) {
          spec.detection.selector = sel;
          link({ id: 'detectSelector', kind: 'detectSelector', start: c.start, end: c.end });
          continue;
        }
        unknown(n);
      }
    },
  });
}
