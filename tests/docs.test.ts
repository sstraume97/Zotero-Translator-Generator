// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a script without types
import { diagrams } from '../scripts/build-diagrams.mjs';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');

/** The English documents and their Norwegian counterparts. */
const PAIRS: Record<string, string> = {
  'README.md': 'README.nb.md',
  'CHANGELOG.md': 'docs/nb/CHANGELOG.md',
  'CONTRIBUTING.md': 'docs/nb/CONTRIBUTING.md',
  'examples/README.md': 'examples/README.nb.md',
  'docs/README.md': 'docs/nb/README.md',
  'docs/analysis-of-zotero-translators.md': 'docs/nb/analyse-zotero-translators.md',
  'docs/development.md': 'docs/nb/utvikling.md',
  'docs/editing-existing.md': 'docs/nb/redigere-eksisterende.md',
  'docs/generated-code.md': 'docs/nb/generert-kode.md',
  'docs/support-and-roadmap.md': 'docs/nb/stotte-og-veikart.md',
  'docs/troubleshooting.md': 'docs/nb/feilsoking.md',
  'docs/user-guide.md': 'docs/nb/brukerveiledning.md',
  'docs/zotero-translators.md': 'docs/nb/zotero-translatorer.md',
};
const FILES = [...Object.entries(PAIRS).flat(), 'SECURITY.md', 'CODE_OF_CONDUCT.md'];

const withoutCode = (text: string) => text.replace(/^( *)```[\s\S]*?^\1```$/gm, '');
const headings = (path: string) => [...withoutCode(read(path)).matchAll(/^(#+) (.+)$/gm)].map((m) => ({ level: m[1].length, text: m[2] }));

/** The anchors GitHub gives the headings of a file. */
function anchors(path: string): Set<string> {
  const found = new Map<string, number>();
  const result = new Set<string>();
  for (const { text } of headings(path)) {
    const slug = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
    const n = found.get(slug) ?? 0;
    found.set(slug, n + 1);
    result.add(n ? `${slug}-${n}` : slug);
  }
  return result;
}

describe('documentation', () => {
  it('has every document in both languages, with the same structure', () => {
    const docs = (dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.md')).map((f) => `${dir}/${f}`);
    expect([...docs('docs'), ...docs('docs/nb')].filter((f) => !FILES.includes(f))).toEqual([]);
    for (const [en, nb] of Object.entries(PAIRS)) {
      expect(headings(nb).map((h) => h.level), `${en} and ${nb}`).toEqual(headings(en).map((h) => h.level));
      expect(read(en)).toContain(`· [Norsk](${relative(dirname(en), nb)})`);
      expect(read(nb)).toContain(`[English](${relative(dirname(nb), en)}) ·`);
    }
  });

  it('has diagrams that are up to date (npm run diagrams)', () => {
    for (const [file, svg] of diagrams()) expect(read(file), file).toBe(svg);
  });

  it.each(FILES)('has working links in %s', (file) => {
    const broken: string[] = [];
    for (const [, link] of withoutCode(read(file)).replace(/`[^`\n]*`/g, '').matchAll(/(?:\]\(|<img src=\")([^)\s\"]+)/g)) {
      if (/^https?:/.test(link)) continue;
      const [path, anchor] = link.split('#');
      const target = path ? join(dirname(file), path) : file;
      if (!existsSync(join(root, target))) broken.push(link);
      else if (anchor && !anchors(target).has(decodeURIComponent(anchor))) broken.push(link);
    }
    expect(broken).toEqual([]);
  });
});
