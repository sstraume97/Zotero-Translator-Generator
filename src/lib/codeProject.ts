// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Projects where the code is what counts, and the settings are read from it.

import { applySpecToCode, type CodeInfo, type Refusal } from './codeLinks';
import { importTranslator } from './importer';
import type { TranslatorSpec } from './model';
import { buildGeneratedFile, parseTranslatorFile, type ParsedTranslator, type TranslatorHeader } from './translatorFile';

export interface CodeState {
  /** The code without header and test cases */
  text: string;
  header: TranslatorHeader | null;
  /** The code as it was opened, to go back to */
  opened: string;
  info: CodeInfo;
  /** What the settings don't show; see `warnings` in i18n.ts */
  warnings: string[];
  /** Set while the code can't be parsed; the settings are then from the last code that could */
  error?: { message: string; pos: number };
}

export function asParsed(c: Pick<CodeState, 'text' | 'header'>): ParsedTranslator {
  return { header: c.header, code: c.text, testCases: [], embedded: null };
}

/** Reads the settings from edited code. Name, target and the like come from `spec`. */
export function readCode(c: Omit<CodeState, 'info' | 'warnings'>, spec: TranslatorSpec, last?: CodeInfo): { spec: TranslatorSpec; code: CodeState } {
  const r = importTranslator(`${JSON.stringify(c.header ?? { translatorID: '', label: '', translatorType: 4 })}\n${c.text}`, { fromCode: true });
  const syntax = r.warnings.find((w) => w.startsWith('syntaxError'));
  const base = { text: c.text, header: c.header, opened: c.opened };
  if (syntax) {
    const message = syntax.slice('syntaxError:'.length);
    const [, line, col] = /\((\d+):(\d+)\)/.exec(message) ?? [];
    const pos = line ? c.text.split('\n').slice(0, Number(line) - 1).reduce((n, l) => n + l.length + 1, 0) + Number(col) : 0;
    return { spec, code: { ...base, info: last ?? r.code, warnings: r.warnings, error: { message, pos: Math.min(pos, c.text.length) } } };
  }
  return { spec: { ...r.spec, meta: spec.meta, testUrls: spec.testUrls }, code: { ...base, info: r.code, warnings: r.warnings } };
}

/** Starts editing the code of an opened file, or the code generated from the settings. */
export function openCode(file: ParsedTranslator, spec: TranslatorSpec): { spec: TranslatorSpec; code: CodeState } {
  const text = file.code.replace(/^(\r?\n)+/, '').replace(/\s+$/, file.code.includes('\r\n') ? '\r\n' : '\n');
  return readCode({ text, header: file.header, opened: text }, spec);
}

export function codeFromSettings(spec: TranslatorSpec): { spec: TranslatorSpec; code: CodeState } {
  return openCode(parseTranslatorFile(buildGeneratedFile(spec, { embedSpec: false })), spec);
}

/** Makes a change in the settings in the code as well. */
export function changeSettings(code: CodeState, prev: TranslatorSpec, next: TranslatorSpec): { ok: true; code: CodeState } | { ok: false; reason: Refusal | 'syntax' } {
  // Name, target, priority … are in the header
  if (JSON.stringify({ ...prev, meta: null, testUrls: null }) === JSON.stringify({ ...next, meta: null, testUrls: null })) return { ok: true, code };
  if (code.error) return { ok: false, reason: 'syntax' };
  const r = applySpecToCode(code.text, code.info, prev, next);
  return r.ok ? { ok: true, code: { ...code, text: r.code, info: r.info } } : r;
}
