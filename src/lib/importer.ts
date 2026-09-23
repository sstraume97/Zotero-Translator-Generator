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
import { isItemType, resolveField } from './schema';
import { codeWasEdited, parseTranslatorFile, type ParsedTranslator } from './translatorFile';

type Node = any; // acorn's ESTree nodes; kept loose on purpose

export interface ImportResult {
  spec: TranslatorSpec;
  parsed: ParsedTranslator;
  /** 'embedded' = exact round-trip; 'parsed' = recognised from hand-written code. */
  origin: 'embedded' | 'parsed';
  /** Messages about code that could not be represented in the spec. */
  warnings: string[];
  /** The generator can reproduce the translator's behaviour without losing code. */
  complete: boolean;
}

export function importTranslator(raw: string): ImportResult {
  const parsed = parseTranslatorFile(raw);
  const warnings: string[] = [];

  if (!parsed.header) {
    warnings.push('headerMissing');
  } else if (!(parsed.header.translatorType & 4)) {
    warnings.push('notWebTranslator');
  }

  if (parsed.embedded?.spec) {
    const spec = migrateSpec(parsed.embedded.spec);
    if (parsed.header) applyHeader(spec, parsed.header);
    const edited = codeWasEdited(parsed);
    if (edited) warnings.push('editedAfterGeneration');
    return { spec, parsed, origin: 'embedded', warnings, complete: !edited };
  }

  const spec = newSpec();
  spec.testUrls = [];
  if (parsed.header) applyHeader(spec, parsed.header);
  const complete = analyzeCode(parsed.code, spec, warnings);
  spec.testUrls = parsed.testCases.filter((t: any) => t.type === 'web' && t.url).map((t: any) => t.url);
  return { spec, parsed, origin: 'parsed', warnings, complete: complete && warnings.length === 0 };
}

function applyHeader(spec: TranslatorSpec, h: NonNullable<ParsedTranslator['header']>) {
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

/** `doc.querySelector('sel')` / `doc.querySelectorAll('sel')` → selector */
function querySelectorArg(n: Node, method: 'querySelector' | 'querySelectorAll'): string | null {
  n = unwrapChain(n);
  if (methodCall(n) !== method) return null;
  return str(n.arguments[0]);
}

/**
 * Attribute read from element variable `el` in an expression:
 * `ZU.trimInternal(el.textContent)` → '', `el.href` → 'href', `el.getAttribute('x')` → 'x'.
 */
function elementAttribute(n: Node, el: string): string | null {
  n = unwrapChain(n);
  if (!n) return null;
  if (zuCall(n) === 'trimInternal' || zuCall(n) === 'trim') return elementAttribute(n.arguments[0], el);
  if (n.type === 'LogicalExpression' && str(n.right) === '') return elementAttribute(n.left, el);
  if (n.type === 'MemberExpression' && !n.computed && isIdent(n.object, el)) {
    const p = n.property.name;
    if (p === 'textContent' || p === 'innerText') return '';
    if (p === 'href' || p === 'src') return p;
  }
  if (methodCall(n) === 'getAttribute' && isIdent(n.callee.object, el)) return str(n.arguments[0]);
  // `new URL(el.getAttribute('x'), url).href`
  if (n.type === 'MemberExpression' && n.property?.name === 'href' && n.object.type === 'NewExpression' && isIdent(n.object.callee, 'URL')) {
    return elementAttribute(n.object.arguments[0], el);
  }
  return null;
}

type Vars = Map<string, Node>;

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

  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'string' ? plain({ kind: 'constant', value: node.value }) : null;
    case 'TemplateLiteral':
      return node.expressions.length === 0 ? plain({ kind: 'constant', value: node.quasis[0].value.cooked }) : null;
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
    case 'LogicalExpression': {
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
      return null;
    }
    case 'MemberExpression': {
      // `doc.querySelector('sel')?.href`
      if (!node.computed && ['href', 'src'].includes(node.property.name)) {
        const sel = querySelectorArg(node.object, 'querySelector');
        if (sel) return plain({ kind: 'selector', selector: sel, attribute: node.property.name });
      }
      // `doc.querySelector('sel')?.textContent`
      if (!node.computed && ['textContent', 'innerText'].includes(node.property.name)) {
        const sel = querySelectorArg(node.object, 'querySelector');
        if (sel) return plain({ kind: 'selector', selector: sel, attribute: '' });
      }
      // `(X.match(/re/) || [])[n]`
      if (node.computed && node.property.type === 'Literal' && node.object.type === 'LogicalExpression') {
        const call = node.object.left;
        if (methodCall(call) === 'match' && node.object.right.type === 'ArrayExpression') {
          const pattern = regexOf(call.arguments[0]);
          if (pattern !== null) return withT(recurse(call.callee.object), { kind: 'regex', pattern });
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
      // text(doc, 'sel') / attr(doc, 'sel', 'attr') — index arguments aren't supported
      if (isIdent(node.callee, 'text') || isIdent(node.callee, 'innerText')) {
        const sel = str(node.arguments[1]);
        if (sel !== null && node.arguments.length === 2) return plain({ kind: 'selector', selector: sel, attribute: '' });
        return null;
      }
      if (isIdent(node.callee, 'attr')) {
        const sel = str(node.arguments[1]);
        const a = str(node.arguments[2]);
        if (sel !== null && a !== null && node.arguments.length === 3) return plain({ kind: 'selector', selector: sel, attribute: a });
        return null;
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
      if (m === 'trim') return recurse(node.callee.object);
      if (m === 'replace') {
        const pattern = regexOf(node.arguments[0]);
        const replacement = str(node.arguments[1]);
        if (pattern !== null && replacement !== null) {
          return withT(recurse(node.callee.object), { kind: 'replace', pattern, replacement });
        }
      }
      // Array.from(doc.querySelectorAll('sel'), el => …).filter(Boolean).join('sep')
      if (m === 'join' && methodCall(node.callee.object) === 'filter') {
        const from = node.callee.object.callee.object;
        const sel = from?.type === 'CallExpression' && from.callee?.object?.name === 'Array' ? querySelectorArg(from.arguments[0], 'querySelectorAll') : null;
        const fn = from?.arguments?.[1];
        const param = fn?.params?.[0]?.name;
        const attribute = param ? elementAttribute(fn.body, param) : null;
        const join = str(node.arguments[0]);
        if (sel && attribute !== null && join !== null) return plain({ kind: 'selector', selector: sel, attribute, all: true, join });
      }
      return null;
    }
    default:
      return null;
  }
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
function analyzeCode(code: string, spec: TranslatorSpec, warnings: string[]): boolean {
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
  const extra = [...functions.keys()].filter((n) => !KNOWN_FUNCTIONS.includes(n));
  if (extra.length) unknown(`extraFunctions:${extra.join(', ')}`);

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
  if (/\brequest(?:Text|JSON|Document)?\s*\(|ZU\.do(?:Get|Post)|processDocuments/.test(code.replace(/await scrape\(await requestDocument\(url\)\)/g, ''))) {
    unknown('httpRequests');
  }
  if (/ZU\.xpath|Zotero\.Utilities\.xpath|\.evaluate\(/.test(code)) unknown('xpath');
  if (/loadTranslator\(\s*['"](?:import|search)['"]/.test(code)) unknown('otherTranslators');

  // --- item type (single-type translators)
  if (!spec.typeRules.length) {
    const itemTypes: string[] = [];
    const literalOrFallback = (n: Node) => str(n) ?? (n?.type === 'LogicalExpression' ? str(n.right) : null);
    simple(ast, {
      NewExpression(n: Node) {
        const callee = n.callee;
        if (callee.type === 'MemberExpression' && isIdent(callee.object, 'Zotero') && callee.property.name === 'Item') {
          const t = literalOrFallback(n.arguments[0]);
          if (t) itemTypes.push(t);
        }
      },
      AssignmentExpression(n: Node) {
        if (n.left.type === 'MemberExpression' && n.left.property?.name === 'itemType') {
          const t = literalOrFallback(n.right);
          if (t) itemTypes.push(t);
        }
      },
    });
    const detectReturns: string[] = [];
    const detectFnForTypes = functions.get('detectWeb');
    if (detectFnForTypes) {
      simple(detectFnForTypes, {
        ReturnStatement(n: Node) {
          const v = str(n.argument);
          if (v && v !== 'multiple') detectReturns.push(v);
        },
      });
    }
    const typeCandidates = [...itemTypes, ...detectReturns].filter(isItemType);
    spec.itemType = typeCandidates[0] ?? 'webpage';
    if (new Set(typeCandidates).size > 1) unknown('multipleItemTypes');
  }

  // --- detection
  const detectFn = functions.get('detectWeb');
  if (detectFn) analyzeDetect(detectFn, spec, unknown);

  // --- multiple
  const gsr = functions.get('getSearchResults');
  if (gsr) {
    let rowSelector: string | null = null;
    simple(gsr, {
      CallExpression(n: Node) {
        rowSelector ??= querySelectorArg(n, 'querySelectorAll');
      },
    });
    if (rowSelector) spec.multiple = { enabled: true, rowSelector };
    else unknown('searchResults');
  }

  // --- fields, creators, tags, attachments (in any function except detect/search/helpers)
  const itemNames = new Set(['item', 'newItem']);
  const vars: Vars = new Map();
  const fields: FieldMapping[] = [];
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

  for (const [name, fn] of functions) {
    if (['detectWeb', 'getSearchResults', ...HELPERS].includes(name)) continue;

    // Collect local variable initialisers and EM handler item names first
    simple(fn, {
      VariableDeclarator(n: Node) {
        if (isIdent(n.id) && n.init) vars.set(n.id.name, n.init);
      },
      CallExpression(n: Node) {
        if (methodCall(n) === 'setHandler' && str(n.arguments[0]) === 'itemDone') {
          const cb = n.arguments[1];
          const p = cb?.params?.[1];
          if (isIdent(p)) itemNames.add(p.name);
        }
      },
      AssignmentExpression(n: Node) {
        // `let x = ...; x = transform(x);` → keep the latest expression, resolved against the earlier one
        if (isIdent(n.left) && vars.has(n.left.name)) {
          const prev = vars.get(n.left.name);
          vars.set(n.left.name, substitute(n.right, n.left.name, prev));
        }
      },
    });

    ancestor(fn, {
      AssignmentExpression(n: Node, _state: unknown, ancestors: Node[]) {
        const left = n.left;
        if (left.type !== 'MemberExpression' || left.computed || !isItemObject(left.object, itemNames)) return;
        const prop = left.property.name;
        if (prop === 'attachments') {
          if (/Snapshot/.test(code.slice(n.start, n.end))) snapshotFilteredOut = true;
          return;
        }
        if (IGNORED_ITEM_PROPS.has(prop)) return;
        const ruleIds = rulesAround(ancestors);
        const types = variantTypes(ruleIds);
        // Keep the name if it is valid for one of the types; otherwise map a base field
        const field = types.some((t) => resolveField(t, prop) === prop)
          ? prop
          : (types.map((t) => resolveField(t, prop)).find(Boolean) ?? null);
        if (!field) {
          unknown(`unknownField:${prop}`);
          return;
        }
        const value = parseValue(n.right, scopeVars(ancestors, vars));
        if (!value) {
          unknown(`unrecognizedValue:${prop}`);
          return;
        }
        const condition = conditionAround(ancestors, scopeVars(ancestors, vars));
        if (condition === null) {
          unknown(`unrecognizedValue:${prop}`);
          return;
        }
        // A later assignment to the same field in the same scope replaces the earlier one
        const same = fields.findIndex((f) => f.field === field && f.rules.join() === ruleIds.join() && !f.condition && !condition);
        const mapping: FieldMapping = { id: uid(), field, ...value, rules: ruleIds, ...(condition ? { condition } : {}) };
        if (same === -1) fields.push(mapping);
        else fields[same] = mapping;
      },
      CallExpression(n: Node, _state: unknown, ancestors: Node[]) {
        if (methodCall(n) !== 'push') return;
        const target = n.callee.object;
        if (target.type !== 'MemberExpression' || !isItemObject(target.object, itemNames)) return;
        const list = target.property.name;
        const arg = n.arguments[0];
        const ruleIds = rulesAround(ancestors);
        if (list === 'creators') {
          const c = parseCreatorPush(arg, ancestors);
          if (c) spec.creators.push({ ...c, rules: ruleIds });
          else unknown('creators');
        } else if (list === 'tags') {
          const tags = parseListPush(arg, ancestors);
          if (tags) spec.tags = newTagConfig(tags);
          else unknown('tags');
        } else if (list === 'attachments') {
          parseAttachment(arg, ancestors, spec, scopeVars(ancestors, vars), ruleIds, unknown);
        } else if (list === 'notes') {
          const note = parseNotePush(arg, scopeVars(ancestors, vars));
          if (note) spec.notes.push({ id: uid(), ...note, rules: ruleIds });
          else unknown('notes');
        }
      },
    });
  }

  // The generator adds `item.url = url` itself when scraping without EM
  spec.fields = fields.filter(
    (f) => !(!spec.useEM && f.field === 'url' && f.source.kind === 'url' && !f.fallbacks.length && !f.transforms.length && !f.rules.length),
  );
  if (spec.useEM) spec.attachments.snapshot = !snapshotFilteredOut;
  // Dedupe creators (a loop may push in two branches)
  const creatorKey = (c: CreatorMapping) => JSON.stringify([c.from, c.selector, c.value, c.creatorType, c.rules]);
  spec.creators = spec.creators.filter((c, i, all) => all.findIndex((o) => creatorKey(o) === creatorKey(c)) === i);
  return complete;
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
 * Falls back to function-wide variables for anything not found.
 */
function scopeVars(ancestors: Node[], fallback: Vars): Vars {
  const vars: Vars = new Map(fallback);
  for (let i = 0; i < ancestors.length - 1; i++) {
    const block = ancestors[i];
    const body = block.type === 'BlockStatement' || block.type === 'Program' ? block.body : null;
    if (!body) continue;
    const current = ancestors[i + 1];
    for (const stmt of body) {
      if (stmt === current) break;
      if (stmt.type === 'VariableDeclaration') {
        for (const d of stmt.declarations) if (isIdent(d.id) && d.init) vars.set(d.id.name, d.init);
      } else if (stmt.type === 'ExpressionStatement' && stmt.expression.type === 'AssignmentExpression' && isIdent(stmt.expression.left)) {
        const name = stmt.expression.left.name;
        const prev = vars.get(name);
        vars.set(name, prev ? substitute(stmt.expression.right, name, prev) : stmt.expression.right);
      } else if (stmt.type === 'IfStatement' && !stmt.alternate) {
        // `if (fileURL) fileURL = new URL(fileURL, url).href;`
        const inner = stmt.consequent.type === 'ExpressionStatement' ? stmt.consequent.expression : null;
        if (inner?.type === 'AssignmentExpression' && isIdent(inner.left) && vars.has(inner.left.name)) {
          vars.set(inner.left.name, substitute(inner.right, inner.left.name, vars.get(inner.left.name)));
        }
      }
    }
  }
  return vars;
}

/** Replaces identifier `name` in `expr` with `prev` (for `x = f(x)` chains). */
function substitute(expr: Node, name: string, prev: Node): Node {
  const clone = structuredClone(expr);
  const visit = (n: Node): Node => {
    if (!n || typeof n !== 'object') return n;
    if (isIdent(n, name)) return prev;
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) n[k] = v.map(visit);
      else if (v && typeof v === 'object' && typeof v.type === 'string') n[k] = visit(v);
    }
    return n;
  };
  return visit(clone);
}

function enclosingForOf(ancestors: Node[]): Node | null {
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const a = ancestors[i];
    if (a.type === 'ForOfStatement') {
      // For nested split loops the outer loop has the selector
      if (querySelectorArg(a.right, 'querySelectorAll')) return a;
    }
  }
  return null;
}

const loopVar = (loop: Node): string | null => loop?.left?.declarations?.[0]?.id?.name ?? null;

type ListSource = Pick<TagConfig, 'from' | 'selector' | 'attribute' | 'value' | 'split' | 'transforms'>;

/**
 * Where the names or tags pushed with `nameNode` come from: a loop over
 * `doc.querySelectorAll(…)` (elements) or one value, optionally split with
 * `for (let name of <x>.split(/re/))`, and the clean-up applied to each of them.
 */
function parseListPush(nameNode: Node, ancestors: Node[]): ListSource | null {
  const vars = scopeVars(ancestors, new Map());
  const qsLoop = enclosingForOf(ancestors);
  let splitLoop: Node = null;
  for (let i = ancestors.length - 1; i >= 0 && ancestors[i] !== qsLoop; i--) {
    if (ancestors[i].type === 'ForOfStatement' && methodCall(ancestors[i].right) === 'split') {
      splitLoop = ancestors[i];
      break;
    }
  }
  const split = splitLoop ? regexOf(splitLoop.right.arguments[0]) : '';
  if (split === null) return null;
  const splitVar = splitLoop ? loopVar(splitLoop) : null;
  const el = qsLoop ? loopVar(qsLoop) : null;
  let attribute = '';
  const base = (n: Node) => {
    if (splitVar) return isIdent(n, splitVar);
    const a = el ? elementAttribute(n, el) : null;
    if (a === null) return false;
    attribute = a;
    return true;
  };
  const parsed = parseValue(nameNode, vars, 0, base);
  if (!parsed || parsed.fallbacks.length) return null;
  const fromBase = parsed.source.kind === 'constant' && parsed.source.value === BASE;

  if (qsLoop) {
    if (!fromBase) return null;
    if (splitLoop) attribute = elementAttribute(splitLoop.right.callee.object, el ?? '') ?? '';
    return { from: 'elements', selector: querySelectorArg(qsLoop.right, 'querySelectorAll')!, attribute, value: { kind: 'selector', selector: '', attribute: '' }, split, transforms: parsed.transforms };
  }
  if (splitLoop) {
    const value = parseValue(splitLoop.right.callee.object, vars);
    if (!fromBase || !value || value.fallbacks.length || value.transforms.length) return null;
    return { from: 'value', selector: '', attribute: '', value: value.source, split, transforms: parsed.transforms };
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
    if (arg.arguments[2]?.type === 'Literal' && arg.arguments[2].value === true) nameFormat = 'lastFirst';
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

function parseAttachment(arg: Node, ancestors: Node[], spec: TranslatorSpec, vars: Vars, rules: string[], unknown: (k: string) => void) {
  if (arg?.type !== 'ObjectExpression') return unknown('attachments');
  if (str(propOf(arg, 'title')) === 'Snapshot' || isIdent(propOf(arg, 'document'), 'doc')) {
    spec.attachments.snapshot = true;
    return;
  }
  const mime = str(propOf(arg, 'mimeType'));
  const snapshotFalse = propOf(arg, 'snapshot')?.value === false;
  const kind: FileKind | undefined = snapshotFalse && mime === 'text/html' ? 'link' : mime ? KIND_BY_MIME.get(mime) : 'other';
  if (!kind) return unknown('attachments');

  // Title: 'Fixed' or `ZU.trimInternal(link.textContent) || 'Fallback'`
  const titleNode = propOf(arg, 'title');
  let titleFrom: FileAttachment['titleFrom'] = 'fixed';
  let title = str(titleNode);
  if (title === null && titleNode?.type === 'LogicalExpression') {
    titleFrom = 'text';
    title = str(titleNode.right);
  }
  if (title === null) return unknown('attachments');
  if (title === FILE_KINDS[kind].title) title = '';

  const urlNode = propOf(arg, 'url');
  const loop = enclosingForOf(ancestors);
  const el = loopVar(loop);
  // Generated loop: `for (let link of doc.querySelectorAll(sel)) { let fileURL = link.href; … }`
  if (loop && el && isIdent(urlNode)) {
    const init = vars.get(urlNode.name);
    const attribute = init ? elementAttribute(init, el) : null;
    if (attribute !== null) {
      let urlFilter = '';
      let all = true;
      simple(loop.body, {
        CallExpression(n: Node) {
          if (methodCall(n) === 'test' && isIdent(n.arguments[0], urlNode.name)) urlFilter = regexOf(n.callee.object) ?? urlFilter;
        },
        BreakStatement() {
          all = false;
        },
      });
      spec.attachments.files.push(
        newFileAttachment({ selector: querySelectorArg(loop.right, 'querySelectorAll')!, attribute: attribute === 'href' ? '' : attribute, all, urlFilter, kind, titleFrom, title, rules }),
      );
      return;
    }
  }
  // `let pdfURL = doc.querySelector(sel)?.href; … push({ url: pdfURL, … })` or an inline expression
  const url = parseValue(urlNode, vars);
  if (url?.source.kind === 'selector' && !url.source.all && ['href', 'src', 'content'].includes(url.source.attribute) && !url.transforms.length) {
    spec.attachments.files.push(
      newFileAttachment({ selector: url.source.selector, attribute: url.source.attribute === 'href' ? '' : url.source.attribute, kind, titleFrom, title, rules }),
    );
    return;
  }
  unknown('attachments');
}

function analyzeDetect(fn: Node, spec: TranslatorSpec, unknown: (k: string) => void) {
  // Find the `if (cond) return 'itemType'` branch (or the branch returning ITEM_TYPES[…])
  simple(fn, {
    IfStatement(n: Node) {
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
      if ((!value || value === 'multiple') && !variantBranch) return;
      if (spec.detection.urlPattern || spec.detection.selector) return;
      const conds: Node[] = [];
      const flatten = (c: Node) => {
        if (c.type === 'LogicalExpression' && c.operator === '&&') {
          flatten(c.left);
          flatten(c.right);
        } else conds.push(c);
      };
      flatten(n.test);
      for (const c of conds) {
        const call = unwrapChain(c);
        // getSearchResults(doc, true) as a condition belongs to the list-page branch
        if (call.type === 'CallExpression' && isIdent(call.callee, 'getSearchResults')) continue;
        // /re/.test(url)
        if (methodCall(call) === 'test' && isIdent(call.arguments[0], 'url') && regexOf(call.callee.object) !== null) {
          spec.detection.urlPattern = regexOf(call.callee.object)!;
          continue;
        }
        // url.includes('x') / url.match(/re/) / url.search(/re/)
        if (['includes', 'match', 'search'].includes(methodCall(call) ?? '') && isIdent(call.callee.object, 'url')) {
          const s = str(call.arguments[0]);
          const r = regexOf(call.arguments[0]);
          if (s !== null) spec.detection.urlPattern = escapeRegex(s);
          else if (r !== null) spec.detection.urlPattern = r;
          else unknown('detectCondition');
          continue;
        }
        // url.indexOf('x') != -1 / > -1 / >= 0 – only comparisons meaning "contains"
        const contains =
          call.type === 'BinaryExpression' &&
          ((['!=', '!=='].includes(call.operator) && call.right.type === 'UnaryExpression' && call.right.operator === '-' && call.right.argument.value === 1) ||
            (call.operator === '>' && call.right.type === 'UnaryExpression' && call.right.operator === '-' && call.right.argument.value === 1) ||
            (call.operator === '>=' && call.right.type === 'Literal' && call.right.value === 0));
        if (contains && methodCall(call.left) === 'indexOf' && isIdent(call.left.callee.object, 'url')) {
          const s = str(call.left.arguments[0]);
          if (s !== null) {
            spec.detection.urlPattern = escapeRegex(s);
            continue;
          }
        }
        // doc.querySelector('sel')
        const sel = querySelectorArg(call, 'querySelector');
        if (sel) {
          spec.detection.selector = sel;
          continue;
        }
        // text(doc, 'sel') used as existence check
        if (call.type === 'CallExpression' && isIdent(call.callee, 'text') && str(call.arguments[1])) {
          spec.detection.selector = str(call.arguments[1])!;
          continue;
        }
        unknown('detectCondition');
      }
    },
  });
}
