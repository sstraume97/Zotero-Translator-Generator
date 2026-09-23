// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Turns an existing translator file back into a TranslatorSpec.
//
// Files made by this extension carry an embedded spec and round-trip exactly.
// For hand-written translators, the code is parsed with acorn and the patterns the
// generator itself produces (text()/attr() assignments, EM handler, creator loops,
// getSearchResults, detectWeb conditions ...) are recognised. Anything else is
// reported, so the user can decide whether to keep the original code.

import { parse } from 'acorn';
import { ancestor, simple } from 'acorn-walk';
import {
  EM_TRANSLATOR_ID,
  escapeRegex,
  newSpec,
  uid,
  type CreatorMapping,
  type FieldMapping,
  type NameFormat,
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
    const spec = structuredClone(parsed.embedded.spec);
    if (parsed.header) applyHeader(spec, parsed.header);
    const edited = codeWasEdited(parsed);
    if (edited) warnings.push('editedAfterGeneration');
    return { spec, parsed, origin: 'embedded', warnings, complete: !edited };
  }

  const spec = newSpec();
  spec.fields = [];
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

type Vars = Map<string, Node>;

interface Parsed {
  source: ValueSource;
  transforms: Transform[];
}

/** Recognises the value expressions generator.ts emits (and common hand-written equivalents). */
export function parseValue(node: Node, vars: Vars, depth = 0): Parsed | null {
  if (!node || depth > 12) return null;
  node = unwrapChain(node);
  const recurse = (n: Node) => parseValue(n, vars, depth + 1);
  const withT = (inner: Parsed | null, t: Transform): Parsed | null => (inner ? { ...inner, transforms: [...inner.transforms, t] } : null);

  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'string' ? { source: { kind: 'constant', value: node.value }, transforms: [] } : null;
    case 'TemplateLiteral':
      return node.expressions.length === 0
        ? { source: { kind: 'constant', value: node.quasis[0].value.cooked }, transforms: [] }
        : null;
    case 'Identifier':
      if (node.name === 'url') return { source: { kind: 'url' }, transforms: [] };
      if (vars.has(node.name)) {
        const v = vars.get(node.name);
        vars.delete(node.name); // guard against cycles
        const r = recurse(v);
        vars.set(node.name, v);
        return r;
      }
      return null;
    case 'LogicalExpression': {
      // `x || ''`, `ZU.strToISO(d) || d`, `(...)?.href || ''`
      if (node.operator !== '||') return null;
      const rightEmpty = str(node.right) === '';
      const isoFallback = zuCall(node.left) === 'strToISO';
      return rightEmpty || isoFallback ? recurse(node.left) : null;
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
        if (sel) return { source: { kind: 'selector', selector: sel, attribute: node.property.name }, transforms: [] };
      }
      // `doc.querySelector('sel')?.textContent`
      if (!node.computed && ['textContent', 'innerText'].includes(node.property.name)) {
        const sel = querySelectorArg(node.object, 'querySelector');
        if (sel) return { source: { kind: 'selector', selector: sel, attribute: '' }, transforms: [] };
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
        if (sel !== null && node.arguments.length === 2) return { source: { kind: 'selector', selector: sel, attribute: '' }, transforms: [] };
        return null;
      }
      if (isIdent(node.callee, 'attr')) {
        const sel = str(node.arguments[1]);
        const a = str(node.arguments[2]);
        if (sel !== null && a !== null && node.arguments.length === 3) {
          return { source: { kind: 'selector', selector: sel, attribute: a }, transforms: [] };
        }
        return null;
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
  const extra = [...functions.keys()].filter((n) => !['detectWeb', 'doWeb', 'getSearchResults', 'scrape'].includes(n));
  if (extra.length) unknown(`extraFunctions:${extra.join(', ')}`);
  for (const stmt of ast.body) {
    if (stmt.type !== 'FunctionDeclaration' && stmt.type !== 'EmptyStatement') unknown('topLevelCode');
  }

  spec.useEM = code.includes(EM_TRANSLATOR_ID);
  if (/\brequest(?:Text|JSON|Document)?\s*\(|ZU\.do(?:Get|Post)|processDocuments/.test(code.replace(/await scrape\(await requestDocument\(url\)\)/g, ''))) {
    unknown('httpRequests');
  }
  if (/ZU\.xpath|Zotero\.Utilities\.xpath|\.evaluate\(/.test(code)) unknown('xpath');
  if (/loadTranslator\(\s*['"](?:import|search)['"]/.test(code)) unknown('otherTranslators');

  // --- item type
  const itemTypes: string[] = [];
  simple(ast, {
    NewExpression(n: Node) {
      const callee = n.callee;
      if (callee.type === 'MemberExpression' && isIdent(callee.object, 'Zotero') && callee.property.name === 'Item') {
        const t = str(n.arguments[0]);
        if (t) itemTypes.push(t);
      }
    },
    AssignmentExpression(n: Node) {
      if (n.left.type === 'MemberExpression' && n.left.property?.name === 'itemType') {
        const t = str(n.right);
        if (t) itemTypes.push(t);
      }
    },
  });
  const detectFn = functions.get('detectWeb');
  const detectReturns: string[] = [];
  if (detectFn) {
    simple(detectFn, {
      ReturnStatement(n: Node) {
        const v = str(n.argument);
        if (v && v !== 'multiple') detectReturns.push(v);
      },
    });
  }
  const typeCandidates = [...itemTypes, ...detectReturns].filter(isItemType);
  spec.itemType = typeCandidates[0] ?? 'webpage';
  if (new Set(typeCandidates).size > 1) unknown('multipleItemTypes');

  // --- detection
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

  // --- fields, creators, tags, attachments (in any function except detect/search)
  const itemNames = new Set(['item', 'newItem']);
  const vars: Vars = new Map();
  const fieldMap = new Map<string, FieldMapping>();
  spec.attachments = { snapshot: false, pdfSelector: '' };
  let snapshotFilteredOut = false;

  for (const [name, fn] of functions) {
    if (name === 'detectWeb' || name === 'getSearchResults') continue;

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
      AssignmentExpression(n: Node) {
        const left = n.left;
        if (left.type !== 'MemberExpression' || left.computed || !isItemObject(left.object, itemNames)) return;
        const prop = left.property.name;
        if (prop === 'attachments') {
          if (/Snapshot/.test(code.slice(n.start, n.end))) snapshotFilteredOut = true;
          return;
        }
        if (IGNORED_ITEM_PROPS.has(prop)) return;
        const field = resolveField(spec.itemType, prop) ?? (prop === 'url' ? 'url' : null);
        if (!field) {
          unknown(`unknownField:${prop}`);
          return;
        }
        const value = parseValue(n.right, vars);
        if (!value) {
          unknown(`unrecognizedValue:${prop}`);
          return;
        }
        fieldMap.set(field, { id: uid(), field, ...value });
      },
      CallExpression(n: Node, _state: unknown, ancestors: Node[]) {
        if (methodCall(n) !== 'push') return;
        const target = n.callee.object;
        if (target.type !== 'MemberExpression' || !isItemObject(target.object, itemNames)) return;
        const list = target.property.name;
        const arg = n.arguments[0];
        if (list === 'creators') {
          const c = parseCreatorPush(arg, ancestors);
          if (c) spec.creators.push(c);
          else unknown('creators');
        } else if (list === 'tags') {
          const loop = enclosingForOf(ancestors);
          const sel = loop && querySelectorArg(loop.right, 'querySelectorAll');
          if (sel) spec.tagSelector = sel;
          else unknown('tags');
        } else if (list === 'attachments') {
          parseAttachment(arg, spec, vars, unknown);
        } else if (list === 'notes') {
          unknown('notes');
        }
      },
    });
  }

  // The generator adds `item.url = url` itself when scraping without EM
  const urlField = fieldMap.get('url');
  if (!spec.useEM && urlField?.source.kind === 'url' && !urlField.transforms.length) fieldMap.delete('url');
  spec.fields = [...fieldMap.values()];
  if (spec.useEM) spec.attachments.snapshot = !snapshotFilteredOut;
  // Dedupe creators (a loop may push in two branches)
  spec.creators = spec.creators.filter(
    (c, i, all) => all.findIndex((o) => o.selector === c.selector && o.creatorType === c.creatorType) === i,
  );
  return complete;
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

function parseCreatorPush(arg: Node, ancestors: Node[]): CreatorMapping | null {
  const loop = enclosingForOf(ancestors);
  const selector = loop && querySelectorArg(loop.right, 'querySelectorAll');
  if (!selector) return null;

  // Inner `for (let name of el.textContent.split(/re/))`
  let split = '';
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const a = ancestors[i];
    if (a === loop) break;
    if (a.type === 'ForOfStatement' && methodCall(a.right) === 'split') {
      split = regexOf(a.right.arguments[0]) ?? '';
    }
  }

  let creatorType: string | null = null;
  let nameFormat: NameFormat = 'firstLast';
  if (zuCall(arg) === 'cleanAuthor') {
    creatorType = str(arg.arguments[1]);
    if (arg.arguments[2]?.type === 'Literal' && arg.arguments[2].value === true) nameFormat = 'lastFirst';
  } else if (arg?.type === 'ObjectExpression') {
    const prop = (k: string) => arg.properties.find((p: Node) => p.key?.name === k || p.key?.value === k)?.value;
    creatorType = str(prop('creatorType'));
    if (prop('fieldMode')?.value === 1) nameFormat = 'single';
    else return null;
  }
  if (!creatorType) return null;
  return { id: uid(), creatorType, selector, split, nameFormat };
}

function parseAttachment(arg: Node, spec: TranslatorSpec, vars: Vars, unknown: (k: string) => void) {
  if (arg?.type !== 'ObjectExpression') return unknown('attachments');
  const prop = (k: string) => arg.properties.find((p: Node) => p.key?.name === k || p.key?.value === k)?.value;
  if (str(prop('title')) === 'Snapshot' || isIdent(prop('document'), 'doc')) {
    spec.attachments.snapshot = true;
    return;
  }
  if (str(prop('mimeType')) === 'application/pdf') {
    const url = parseValue(prop('url'), vars);
    if (url?.source.kind === 'selector' && ['href', 'src'].includes(url.source.attribute) && !url.transforms.length) {
      spec.attachments.pdfSelector = url.source.selector;
      return;
    }
  }
  unknown('attachments');
}

function analyzeDetect(fn: Node, spec: TranslatorSpec, unknown: (k: string) => void) {
  // Find the `if (cond) return 'itemType'` branch
  simple(fn, {
    IfStatement(n: Node) {
      const ret = n.consequent.type === 'BlockStatement' ? n.consequent.body[0] : n.consequent;
      const value = ret?.type === 'ReturnStatement' ? str(ret.argument) : null;
      if (!value || value === 'multiple' || spec.detection.urlPattern || spec.detection.selector) return;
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
        // /re/.test(url)
        if (methodCall(call) === 'test' && isIdent(call.arguments[0], 'url') && regexOf(call.callee.object) !== null) {
          spec.detection.urlPattern = regexOf(call.callee.object)!;
          continue;
        }
        // url.includes('x') / url.indexOf('x') != -1 / url.match(/re/) / url.search(/re/)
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
