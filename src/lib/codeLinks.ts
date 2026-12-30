// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Partial editing of hand-written translators. importer.ts records where each recognised
// setting is in the code; a change to that setting in the panel rewrites only that part,
// and everything else stays exactly as it was written.

import { parse } from 'acorn';
import { full } from 'acorn-walk';
import {
  FORMAT_DATE_HELPER,
  JSONLD_HELPER,
  LABEL_HELPER,
  TEMPLATE_HELPER,
  TEXT_WITHOUT_HELPER,
  conditionLines,
  creatorLines,
  effectiveChain,
  fileLines,
  hasListSource,
  hasSource,
  noteLines,
  q,
  re,
  resolveTables,
  tableDeclaration,
  tagLines,
  valueExpr,
} from './generator';
import type { FieldMapping, TranslatorSpec } from './model';

/** A setting and the code it comes from. Offsets are in the code without header and tests. */
export interface CodeLink {
  /** The mapping's id, or a fixed name for settings there is one of. */
  id: string;
  kind: 'field' | 'creators' | 'tags' | 'notes' | 'attachments' | 'itemType' | 'detectUrl' | 'detectSelector' | 'rowSelector';
  /** The part rewritten when the setting changes: a value, or the whole statement. */
  start: number;
  end: number;
  /** Removed when the setting is deleted; missing = it can't be deleted from the panel. */
  stmt?: [number, number];
  /** Name of the item variable at this place. */
  item?: string;
  /** Whether the code there has a `url` variable. */
  hasUrl?: boolean;
  /** The condition around the code, for display. */
  context?: string;
  /** Added from the panel: the whole statement is ours, including any condition. */
  added?: boolean;
}

/** Code the settings don't show. */
export interface CustomBlock {
  kind: 'field' | 'creators' | 'tags' | 'notes' | 'attachments' | 'detection' | 'searchResults' | 'function' | 'topLevel' | 'custom';
  /** The field or function name */
  label: string;
  start: number;
  end: number;
}

export interface CodeInfo {
  links: CodeLink[];
  blocks: CustomBlock[];
  /** The item types the code can give. */
  types: string[];
  /** Ids of settings that were recognised, but can only be changed in the code. */
  locked: string[];
  /** Where new statements go; null = nothing can be added from the panel. */
  insert: { pos: number; item: string; hasUrl: boolean } | null;
}

/** Why a change could not be made in the code; the panel shows a message for each. */
export type Refusal = 'locked' | 'noInsert' | 'helperConflict' | 'invalid';

export type PatchResult = { ok: true; code: string; info: CodeInfo } | { ok: false; reason: Refusal };

class Refused extends Error {
  constructor(readonly reason: Refusal) {
    super(reason);
  }
}

const HELPERS: Record<string, string[]> = {
  getValueByLabel: LABEL_HELPER,
  getTextWithout: TEXT_WITHOUT_HELPER,
  fillTemplate: TEMPLATE_HELPER,
  formatDate: FORMAT_DATE_HELPER,
  getJSONLD: JSONLD_HELPER,
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function lineOf(code: string, pos: number): number {
  return code.slice(0, pos).split('\n').length;
}

/** The code being changed, with every recorded offset kept up to date. */
class Patcher {
  info: CodeInfo;

  constructor(public code: string, info: CodeInfo) {
    this.info = structuredClone(info);
  }

  /** Text with the line breaks the code uses. */
  eol(text: string): string {
    return this.code.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text;
  }

  /** Replaces a range. Ranges that contain it grow; ranges after it move. */
  splice(start: number, end: number, text: string) {
    text = this.eol(text);
    const by = text.length - (end - start);
    this.code = this.code.slice(0, start) + text + this.code.slice(end);
    const from = (p: number) => (p >= end && !(p === start && start === end) ? p + by : p > start ? start : p);
    const to = (p: number) => (p >= end ? p + by : p > start ? start + text.length : p);
    for (const l of this.info.links) {
      const inserting = start === end;
      const before = inserting && l.end === start;
      l.start = inserting && l.start === start ? l.start + by : from(l.start);
      l.end = before ? l.end : to(l.end);
      if (l.stmt) l.stmt = [inserting && l.stmt[0] === start ? l.stmt[0] + by : from(l.stmt[0]), inserting && l.stmt[1] === start ? l.stmt[1] : to(l.stmt[1])];
    }
    this.info.blocks = this.info.blocks
      .filter((b) => !(end > start && b.start >= start && b.end <= end))
      .map((b) => ({ ...b, start: b.start >= end ? b.start + by : b.start, end: b.end >= end && !(start === end && b.end === start) ? b.end + by : b.end }));
    if (this.info.insert && this.info.insert.pos >= end) this.info.insert.pos += by;
  }

  indentAt(pos: number): string {
    const line = this.code.slice(this.code.lastIndexOf('\n', pos - 1) + 1, pos);
    return /^[ \t]*/.exec(line)![0];
  }

  /** Rewrites the linked range; a link's own range is set exactly. */
  replaceLink(link: CodeLink, text: string) {
    text = this.eol(text);
    const live = this.info.links.find((l) => l === link)!;
    const { start, end } = live;
    const whole = live.stmt && live.stmt[0] === start && live.stmt[1] === end;
    this.splice(start, end, text);
    live.start = start;
    live.end = start + text.length;
    if (whole) live.stmt = [live.start, live.end];
  }

  remove(link: CodeLink) {
    if (!link.stmt) throw new Refused('locked');
    let [start, end] = link.stmt;
    this.info.links = this.info.links.filter((l) => l !== link);
    // Take the whole line when nothing else is on it
    const lineStart = this.code.lastIndexOf('\n', start - 1) + 1;
    const rest = /^[ \t]*(\r?\n|$)/.exec(this.code.slice(end));
    if (!this.code.slice(lineStart, start).trim() && rest) {
      start = lineStart;
      end += rest[0].length;
    }
    this.splice(start, end, '');
  }
}

/** Names used in a snippet, with their positions (property names and object keys left out). */
function identifiersIn(code: string): { name: string; start: number; end: number }[] {
  const out: { name: string; start: number; end: number }[] = [];
  let ast;
  try {
    ast = parse(code, { ecmaVersion: 'latest', allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true });
  } catch {
    throw new Refused('invalid');
  }
  full(ast, (n: any) => {
    if (n.type === 'Identifier') out.push({ name: n.name, start: n.start, end: n.end });
  });
  return out;
}

/** Fits generated code to its surroundings: the item's variable name, and `url` when there is none. */
function adapt(snippet: string, at: { item?: string; hasUrl?: boolean }, expression: boolean): string {
  const item = at.item ?? 'item';
  if (item === 'item' && at.hasUrl !== false) return snippet;
  const wrapped = expression ? `(${snippet})` : snippet;
  let out = wrapped;
  const seen = new Set<number>();
  for (const id of identifiersIn(wrapped).sort((a, b) => b.start - a.start)) {
    if (seen.has(id.start)) continue;
    seen.add(id.start);
    const to = id.name === 'item' ? item : id.name === 'url' && at.hasUrl === false ? 'doc.location.href' : null;
    if (to) out = out.slice(0, id.start) + to + out.slice(id.end);
  }
  return expression ? out.slice(1, -1) : out;
}

const chainExpr = (m: FieldMapping): string => {
  const chain = effectiveChain(m);
  return chain ? valueExpr({ ...m, ...chain }) : "''";
};

/** A variable name the code does not use yet. */
function freeName(code: string, base: string): string {
  let name = base;
  for (let i = 2; new RegExp(`\\b${name}\\b`).test(code); i++) name = `${base}${i}`;
  return name;
}

/**
 * Makes the changes between two versions of the settings in the code. Nothing is changed
 * when one of them can't be made.
 */
export function applySpecToCode(code: string, info: CodeInfo, prevSpec: TranslatorSpec, nextSpec: TranslatorSpec): PatchResult {
  try {
    const next = structuredClone(nextSpec);
    // Tables the code already has keep their names
    const inCode = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name) && identifiersIn(code).some((x) => x.name === name);
    const prev = structuredClone(prevSpec);
    const oldTables = resolveTables(prev, inCode);
    const tables = resolveTables(next, inCode);
    const p = new Patcher(code, info);
    patch(p, prev, next);
    if (!same(prevSpec, nextSpec)) addHelpers(p, code, oldTables, tables);
    // Never hand back code that no longer parses
    if (p.code !== code) parse(p.code, { ecmaVersion: 'latest', allowReturnOutsideFunction: true });
    return { ok: true, code: p.code, info: p.info };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, reason: e.reason };
    if (e instanceof SyntaxError) return { ok: false, reason: 'invalid' };
    throw e;
  }
}

function patch(p: Patcher, prev: TranslatorSpec, next: TranslatorSpec) {
  for (const k of ['typeRules', 'ruleFallback', 'useEM'] as const) if (!same(prev[k], next[k])) throw new Refused('locked');
  if (prev.multiple.enabled !== next.multiple.enabled) throw new Refused('locked');

  const literal = (id: CodeLink['kind'], text: string) => {
    const links = p.info.links.filter((l) => l.kind === id);
    if (!links.length) throw new Refused('locked');
    for (const l of links) p.replaceLink(l, text);
  };
  if (prev.itemType !== next.itemType) {
    literal('itemType', q(next.itemType));
    p.info.types = [next.itemType];
  }
  if (prev.detection.urlPattern !== next.detection.urlPattern) literal('detectUrl', next.detection.urlPattern ? `${re(next.detection.urlPattern)}.test(url)` : 'true');
  if (prev.detection.selector !== next.detection.selector) literal('detectSelector', next.detection.selector ? `doc.querySelector(${q(next.detection.selector)})` : 'true');
  if (prev.multiple.rowSelector !== next.multiple.rowSelector) literal('rowSelector', q(next.multiple.rowSelector));

  const em = next.useEM;

  // Fields: only the value is rewritten, so conditions and order in the code stay
  const fieldText = (m: FieldMapping): string => {
    const line = `item.${m.field} = ${chainExpr(m)}${em ? ` || item.${m.field}` : ''};`;
    return (m.condition ? conditionLines(m.condition, [line]) : [line]).join('\n');
  };
  list(p, 'field', prev.fields, next.fields, {
    ready: (m) => !!effectiveChain(m),
    render: fieldText,
    change(link, a, b) {
      if (link.added) return null;
      if (a.field !== b.field || !same(a.rules, b.rules) || !same(a.condition, b.condition)) throw new Refused('locked');
      return chainExpr(b);
    },
  });

  const reset = (name: string, kind: CodeLink['kind']) =>
    em && !p.info.links.some((l) => l.kind === kind) && !p.info.blocks.some((b) => b.kind === kind) ? [`item.${name} = [];`] : [];
  const listRules = (a: { rules: string[] }, b: { rules: string[] }) => {
    if (!same(a.rules, b.rules)) throw new Refused('locked');
    return null;
  };
  list(p, 'creators', prev.creators, next.creators, {
    ready: hasListSource,
    render: (c) => creatorLines(c, c.from === 'value' && !c.split ? freeName(p.code, `${c.creatorType}Name`) : 'name').join('\n'),
    before: () => reset('creators', 'creators'),
    change: (_l, a, b) => listRules(a, b),
  });
  list(p, 'tags', [{ id: 'tags', ...prev.tags }], [{ id: 'tags', ...next.tags }], {
    ready: hasListSource,
    render: (x) => tagLines(x).join('\n'),
    before: () => reset('tags', 'tags'),
    change: () => null,
  });
  list(p, 'notes', prev.notes, next.notes, {
    ready: (n) => hasSource(n.source),
    render: (n) => noteLines(n, freeName(p.code, 'note')).join('\n'),
    change: (_l, a, b) => listRules(a, b),
  });

  // Attachments
  const snapshot = (on: boolean) => (on ? [{ id: 'snapshot' }] : []);
  if (prev.attachments.snapshot !== next.attachments.snapshot) {
    if (em) throw new Refused('locked');
    list(p, 'attachments', snapshot(prev.attachments.snapshot), snapshot(next.attachments.snapshot), {
      ready: () => true,
      render: () => "item.attachments.push({ title: 'Snapshot', document: doc });",
      change: () => null,
    });
  }
  list(p, 'attachments', prev.attachments.files, next.attachments.files, {
    ready: (f) => !!f.selector,
    // The loop skips files that are already added; the set has to exist first
    render: (f) => {
      const lines = fileLines(f);
      return declaresSeen(p, f.id) ? lines.join('\n') : ['let seen = new Set();', ...lines].join('\n');
    },
    change: (_l, a, b) => listRules(a, b),
  });
}

/** Whether `let seen = new Set()` stands before the place the file loop is (or will be) in. */
function declaresSeen(p: Patcher, id: string): boolean {
  const link = p.info.links.find((l) => l.id === id);
  if (link && /let seen = new Set/.test(p.code.slice(link.start, link.end))) return false;
  const pos = link?.start ?? p.info.insert?.pos ?? 0;
  return /\b(?:let|const|var) seen = new Set\(\)/.test(p.code.slice(0, pos));
}

/** Adds, rewrites and removes the statements of one kind of setting. */
function list<T extends { id: string }>(
  p: Patcher,
  kind: CodeLink['kind'],
  prev: T[],
  next: T[],
  o: {
    /** Has something to read, i.e. can be written to the code */
    ready: (x: T) => boolean;
    render: (x: T) => string;
    /** Statements needed before the first one added */
    before?: () => string[];
    /** The new text of the linked range, or null for `render`. Throws when the change can't be made. */
    change: (link: CodeLink, a: T, b: T) => string | null;
  },
) {
  const find = (id: string) => p.info.links.find((l) => l.kind === kind && l.id === id);
  for (const x of prev) {
    if (next.some((y) => y.id === x.id)) continue;
    const link = find(x.id);
    if (link) p.remove(link);
    else if (p.info.locked.includes(x.id) || o.ready(x)) throw new Refused('locked');
  }
  for (const x of next) {
    const old = prev.find((y) => y.id === x.id);
    if (old && same(old, x)) continue;
    const link = find(x.id);
    if (link && old) {
      // A list with nothing to read has no code; it comes back when there is something
      if (kind !== 'field' && !o.ready(x)) {
        p.remove(link);
        continue;
      }
      const own = o.change(link, old, x);
      const text = adapt(own ?? o.render(x), link, own !== null);
      p.replaceLink(link, own === null ? indentRest(text, p.indentAt(link.start)) : text);
      continue;
    }
    if (p.info.locked.includes(x.id)) throw new Refused('locked');
    if (!o.ready(x)) continue;
    const at = p.info.insert;
    if (!at) throw new Refused('noInsert');
    const indent = p.indentAt(at.pos);
    const eol = p.code.includes('\r\n') ? '\r\n' : '\n';
    for (const line of o.before?.() ?? []) p.splice(at.pos, at.pos, adapt(line, at, false) + eol + indent);
    const text = p.eol(indentRest(adapt(o.render(x), at, false), indent));
    const start = p.info.insert!.pos;
    p.splice(start, start, text + eol + indent);
    p.info.links.push({ id: x.id, kind, start, end: start + text.length, stmt: [start, start + text.length], item: at.item, hasUrl: at.hasUrl, added: true });
  }
}

const indentRest = (text: string, indent: string) => text.split('\n').join(`\n${indent}`);

type Table = { name: string; entries: [string, string][] };

const flat = (s: string) => s.replace(/\s+/g, '');

/** Adds the helper functions and lookup tables the code now uses, and removes those a change made unused. */
function addHelpers(p: Patcher, before: string, oldTables: Table[], tables: Table[]) {
  const program = () => (parse(p.code, { ecmaVersion: 'latest', allowReturnOutsideFunction: true }) as any).body as any[];
  const count = (code: string, name: string) => identifiersIn(code).filter((x) => x.name === name).length;
  const removeStatement = (start: number, end: number) => {
    const from = p.code.slice(0, start).replace(/\s+$/, '').length;
    p.splice(from, end, '');
  };

  for (const [name, lines] of Object.entries(HELPERS)) {
    const now = count(p.code, name);
    if (now === count(before, name)) continue;
    const decl = program().find((s) => s.type === 'FunctionDeclaration' && s.id.name === name);
    const ours = decl && flat(p.code.slice(decl.start, decl.end)) === flat(lines.join('\n'));
    if (now && !decl) {
      const end = p.code.replace(/\s+$/, '').length;
      p.splice(end, end, `\n\n${lines.join('\n')}`);
    } else if (decl && now === 1) {
      if (ours) removeStatement(decl.start, decl.end);
    } else if (decl && !ours && now > count(before, name)) throw new Refused('helperConflict');
  }

  const findTable = (name: string) => program().find((s) => s.type === 'VariableDeclaration' && s.declarations.length === 1 && s.declarations[0].id.name === name);
  for (const t of tables) {
    const old = oldTables.find((x) => x.name === t.name);
    if (same(old, t)) continue;
    const text = tableDeclaration(t).join('\n');
    const decl = findTable(t.name);
    if (old && decl) p.splice(decl.start, decl.end, text);
    else if (count(before, t.name)) throw new Refused('helperConflict');
    else if (count(p.code, t.name)) {
      const body = program();
      const first = body.find((s) => s.type === 'FunctionDeclaration') ?? body[0];
      p.splice(first.start, first.start, `${text}\n\n`);
    }
  }
  for (const t of oldTables) {
    const decl = tables.some((x) => x.name === t.name) ? null : findTable(t.name);
    if (decl && count(p.code, t.name) === 1) p.splice(decl.start, decl.end + /^\s*/.exec(p.code.slice(decl.end))![0].length, '');
  }
}
