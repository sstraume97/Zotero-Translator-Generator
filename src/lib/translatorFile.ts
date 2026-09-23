// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Reading and writing complete translator files: JSON header, code, optional
// embedded generator spec, and the test cases block.
// Header/test-case parsing follows zotero/translators' .bin/lib/translator-io.mjs.

import type { TranslatorSpec } from './model';
import { formatZoteroDate, generateTranslator, header as buildHeader, testCasesBlock, type GenerateOptions, type TestCase } from './generator';

const HEADER_RE = /^\s*{[\S\s]*?}\s*?[\r\n]/;
const BEGIN_TESTS = '/** BEGIN TEST CASES **/';
const END_TESTS = '/** END TEST CASES **/';
const BEGIN_SPEC = '/** BEGIN TRANSLATOR GENERATOR SPEC **';
const END_SPEC = '** END TRANSLATOR GENERATOR SPEC **/';

export interface TranslatorHeader {
  translatorID: string;
  label: string;
  creator: string;
  target: string;
  minVersion?: string;
  maxVersion?: string;
  priority: number;
  inRepository?: boolean;
  translatorType: number;
  browserSupport?: string;
  lastUpdated?: string;
  [key: string]: unknown;
}

export interface EmbeddedSpec {
  generator: 'zotero-translator-generator';
  version: 1;
  /** Hash of the generated code section, to detect later hand edits. */
  codeHash: string;
  spec: TranslatorSpec;
}

export interface ParsedTranslator {
  header: TranslatorHeader | null;
  /** Everything between header and test cases, without the embedded spec block. */
  code: string;
  testCases: TestCase[];
  embedded: EmbeddedSpec | null;
}

export function hash(s: string): string {
  // FNV-1a, 32 bit
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** The part of the code that the generator owns: after the license block. */
export function codeBody(code: string): string {
  const end = code.indexOf('***** END LICENSE BLOCK *****');
  const rest = end === -1 ? code : code.slice(code.indexOf('*/', end) + 2);
  return rest.replace(/\r\n/g, '\n').trim();
}

export function parseTranslatorFile(raw: string): ParsedTranslator {
  raw = raw.replace(/^﻿/, '');
  const result: ParsedTranslator = { header: null, code: '', testCases: [], embedded: null };

  const headerMatch = HEADER_RE.exec(raw);
  let rest = raw;
  if (headerMatch) {
    try {
      result.header = JSON.parse(headerMatch[0]);
      rest = raw.slice(headerMatch[0].length);
    } catch {
      /* not a header */
    }
  }

  const b = rest.indexOf(BEGIN_TESTS);
  const e = rest.indexOf(END_TESTS);
  if (b !== -1 && e !== -1) {
    const m = rest.slice(b + BEGIN_TESTS.length, e).match(/var\s+testCases\s*=\s*(\[[\s\S]*\])/);
    if (m) {
      try {
        result.testCases = JSON.parse(m[1]);
      } catch {
        /* keep empty */
      }
    }
    rest = rest.slice(0, b);
  }

  const sb = rest.indexOf(BEGIN_SPEC);
  const se = rest.indexOf(END_SPEC);
  if (sb !== -1 && se !== -1) {
    try {
      result.embedded = JSON.parse(rest.slice(sb + BEGIN_SPEC.length, se));
    } catch {
      /* ignore broken spec block */
    }
    rest = rest.slice(0, sb) + rest.slice(se + END_SPEC.length);
  }

  result.code = rest.replace(/\s+$/, '\n');
  return result;
}

function specBlock(spec: TranslatorSpec, code: string): string {
  const data: EmbeddedSpec = { generator: 'zotero-translator-generator', version: 1, codeHash: hash(codeBody(code)), spec };
  // `*/` inside JSON strings would end the comment; `*\/` is the same string in JSON
  const json = JSON.stringify(data, null, '\t').replace(/\*\//g, '*\\/');
  return `${BEGIN_SPEC}\n${json}\n${END_SPEC}`;
}

function insertBeforeTests(file: string, block: string): string {
  const i = file.indexOf(BEGIN_TESTS);
  return `${file.slice(0, i)}${block}\n\n${file.slice(i)}`;
}

export interface BuildOptions extends GenerateOptions {
  /** Embed the spec so the file can be reopened in the generator. */
  embedSpec: boolean;
}

/** A complete translator file generated from the spec. */
export function buildGeneratedFile(spec: TranslatorSpec, opts: BuildOptions): string {
  const file = generateTranslator(spec, opts);
  if (!opts.embedSpec) return file;
  const code = file.slice(HEADER_RE.exec(file)![0].length, file.indexOf(BEGIN_TESTS));
  return insertBeforeTests(file, specBlock(spec, code));
}

/**
 * Keeps hand-written code as is and only rewrites the header (from the spec's
 * metadata) and the test cases. Used when editing translators the generator
 * can't fully represent.
 */
export function buildPreservedFile(
  original: ParsedTranslator,
  spec: TranslatorSpec,
  tests: TestCase[],
  now = new Date(),
): string {
  const header = { ...(original.header ?? {}), ...buildHeader(spec, formatZoteroDate(now)) };
  // Keep fields the original had that we don't manage (e.g. configOptions, minVersion)
  for (const k of ['minVersion', 'maxVersion', 'inRepository', 'browserSupport', 'translatorType'] as const) {
    if (original.header?.[k] !== undefined) (header as any)[k] = original.header[k];
  }
  return [
    JSON.stringify(header, null, '\t'),
    original.code.replace(/^\n?/, '\n').replace(/\s+$/, ''),
    '',
    testCasesBlock(tests),
    '',
  ].join('\n');
}

/** True when the code was edited by hand after it was generated. */
export function codeWasEdited(parsed: ParsedTranslator): boolean {
  return !!parsed.embedded && parsed.embedded.codeHash !== hash(codeBody(parsed.code));
}
