// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Runs the importer and partial editing over every web translator in zotero/translators.
// Needs a checkout; see docs/analysis-of-zotero-translators.md:
//   ZOTERO_TRANSLATORS=../translators npx vitest run tests/corpus.test.ts

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'acorn';
import { describe, expect, it } from 'vitest';
import { applySpecToCode } from '../src/lib/codeLinks';
import { importTranslator } from '../src/lib/importer';
import type { TranslatorSpec } from '../src/lib/model';
import { parseTranslatorFile } from '../src/lib/translatorFile';

const dir = process.env.ZOTERO_TRANSLATORS;

const files = dir
  ? readdirSync(dir)
      .filter((f) => f.endsWith('.js'))
      .map((name) => ({ name, raw: readFileSync(join(dir, name), 'utf-8') }))
      .filter(({ raw }) => (parseTranslatorFile(raw).header?.translatorType ?? 0) & 4)
  : [];

const strip = (x: unknown) => JSON.stringify(x, (k, v) => (k === 'id' ? undefined : v));

describe.skipIf(!dir)('zotero/translators', () => {
  it('imports every web translator and summarises what is understood', () => {
    const count: Record<string, number> = {};
    const kinds: Record<string, number> = {};
    const add = (o: Record<string, number>, k: string, n = 1) => { o[k] = (o[k] ?? 0) + n; };
    for (const { raw } of files) {
      const r = importTranslator(raw);
      add(count, 'files');
      if (r.complete) add(count, 'complete');
      if (r.code.links.length) add(count, 'withLinks');
      if (r.code.insert) add(count, 'canAdd');
      const s = r.spec;
      if (s.fields.length || s.creators.length || s.attachments.files.length || s.notes.length) add(count, 'withSettings');
      for (const k of ['fields', 'creators', 'notes'] as const) add(count, k, s[k].length);
      add(count, 'attachments', s.attachments.files.length);
      add(count, 'customFields', r.code.blocks.filter((b) => b.kind === 'field').length);
      add(count, 'links', r.code.links.length);
      for (const w of new Set(r.warnings.map((x) => x.split(':')[0]))) add(kinds, w);
    }
    const report = JSON.stringify({ count, warnings: Object.fromEntries(Object.entries(kinds).sort((a, b) => b[1] - a[1])) }, null, 2);
    if (process.env.CORPUS_REPORT) writeFileSync(process.env.CORPUS_REPORT, report);
    expect(count.files).toBe(files.length);
  });

  it('changes nothing when no setting is changed', () => {
    for (const { name, raw } of files) {
      const r = importTranslator(raw);
      const out = applySpecToCode(r.parsed.code, r.code, r.spec, structuredClone(r.spec));
      expect(out.ok && out.code === r.parsed.code, name).toBe(true);
    }
  });

  it('a change to a recognised setting is read back, and nothing else changes', () => {
    const bad: string[] = [];
    let edits = 0;
    const attempt = (name: string, what: string, raw: string, change: (s: TranslatorSpec) => void) => {
      const r = importTranslator(raw);
      const next = structuredClone(r.spec);
      change(next);
      const out = applySpecToCode(r.parsed.code, r.code, r.spec, next);
      edits++;
      if (!out.ok) return void bad.push(`${name} ${what}: refused ${out.reason}`);
      const again = importTranslator(raw.replace(r.parsed.code.trimEnd(), () => out.code.trimEnd()));
      if (strip(again.spec) !== strip(next)) bad.push(`${name} ${what}`);
      if (process.env.CORPUS_DEBUG === name && strip(again.spec) !== strip(next)) writeFileSync(`${process.env.CORPUS_REPORT}.debug.txt`, `${strip(next)}\n${strip(again.spec)}`);
      for (const l of out.info.links) {
        try {
          parse(l.kind === 'field' && !l.added ? `(${out.code.slice(l.start, l.end)})` : `(function(){for(;;){${l.stmt ? out.code.slice(...l.stmt) : ''}}})`, { ecmaVersion: 'latest' });
        } catch {
          bad.push(`${name} ${what}: link ${l.kind} ${l.id} is off`);
        }
      }
    };
    for (const { name, raw } of files) {
      const r = importTranslator(raw);
      r.spec.fields.forEach((f, i) => {
        if (r.code.links.some((l) => l.id === f.id)) attempt(name, `field ${f.field}`, raw, (s) => { s.fields[i].source = { kind: 'selector', selector: '.changed', attribute: 'title' }; s.fields[i].fallbacks = []; s.fields[i].transforms = []; });
      });
      r.spec.creators.forEach((c, i) => {
        if (r.code.links.some((l) => l.id === c.id) && c.from === 'elements') attempt(name, `creator ${i}`, raw, (s) => { s.creators[i].selector = '.changed'; });
      });
      r.spec.attachments.files.forEach((f, i) => {
        if (r.code.links.some((l) => l.id === f.id)) attempt(name, `file ${i}`, raw, (s) => { s.attachments.files[i].selector = '.changed'; });
      });
    }
    if (process.env.CORPUS_REPORT) writeFileSync(`${process.env.CORPUS_REPORT}.edits.txt`, `${edits} edits, ${bad.length} off\n${bad.join('\n')}\n`);
    expect(bad.length, bad.slice(0, 20).join('\n')).toBeLessThan(edits * 0.02);
  }, 300_000);
});
