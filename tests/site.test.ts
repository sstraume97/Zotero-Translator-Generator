// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error a script without types
import { buildSite } from '../scripts/build-site.mjs';
// @ts-expect-error a script without types
import { DEMO_CODE, HOME, PAGES, TEXT } from '../site/content.mjs';
import { generateTranslator } from '../src/lib/generator';
import { newCreator, newSpec } from '../src/lib/model';
import { field, sel } from './specs';

const root = join(__dirname, '..');
const target = mkdtempSync(join(tmpdir(), 'site-'));
let pages: string[] = [];
const html = new Map<string, string>();

beforeAll(() => {
  pages = buildSite(target);
  for (const page of pages) html.set(page, readFileSync(join(target, page), 'utf8'));
});
afterAll(() => rmSync(target, { recursive: true }));

const shape = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
  return typeof value;
};

describe('website', () => {
  it('has every document, at the same place in both languages', () => {
    const files = (lang: string) => PAGES[lang].flatMap(([, list]: [string, string[][]]) => list.map(([, file]) => file));
    const docs = (dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.md')).map((f) => `${dir}/${f}`);
    expect(files('en')).toEqual(expect.arrayContaining(docs('docs')));
    expect(files('nb')).toEqual(expect.arrayContaining(docs('docs/nb')));
    files('en').forEach((file: string, i: number) => {
      const other = files('nb')[i];
      if (file !== other) expect(readFileSync(join(root, file), 'utf8')).toContain(`· [Norsk](${posix.relative(posix.dirname(file), other)})`);
    });
  });

  it('has the same texts in both languages', () => {
    expect(shape(HOME.nb)).toEqual(shape(HOME.en));
    expect(shape(TEXT.nb)).toEqual(shape(TEXT.en));
  });

  it('has working links, anchors and images', () => {
    const broken: string[] = [];
    for (const [page, text] of html) {
      if (page === '404.html') continue;
      for (const [, link] of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (/^https?:/.test(link)) continue;
        const [path, anchor] = link.replace(/\?v=\w+/, '').split('#');
        let file = path ? posix.join(posix.dirname(page), path) : page;
        if (!/\.\w+$/.test(file)) file = posix.join(file, 'index.html');
        if (!existsSync(join(target, file))) broken.push(`${page}: ${link}`);
        else if (anchor && !html.get(file)?.includes(`id="${decodeURIComponent(anchor)}"`)) broken.push(`${page}: ${link}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('draws the diagrams, without the inline styles the page does not allow', () => {
    let drawn = 0;
    for (const [page, text] of html) {
      expect(text, page).not.toMatch(/<style|<[^>]+ style="|accTitle:/);
      for (const [svg] of text.matchAll(/<figure class="diagram">[\s\S]*?<\/figure>/g)) {
        drawn += 1;
        expect(svg, page).toMatch(/<title [^>]*>.+<\/title><desc [^>]*>.+<\/desc>/);
      }
    }
    expect(drawn).toBe(6);
  });

  it('gives the style and the script a new address when they change', () => {
    for (const [page, text] of html) {
      expect(text, page).toMatch(/<link rel="stylesheet" href="[^"]*style\.css\?v=[0-9a-f]{10}">/);
      expect(text, page).toMatch(/<script src="[^"]*site\.js\?v=[0-9a-f]{10}" defer>/);
    }
  });

  it('loads nothing from other websites', () => {
    for (const text of html.values()) expect(text).not.toMatch(/<(?:img|script)[^>]+src="https?:|<link rel="(?:stylesheet|preload|icon)" href="https?:/);
  });

  it('shows the code the generator writes', () => {
    const spec = newSpec('https://www.example.org/reports/tides', 'Test Person');
    spec.itemType = 'report';
    spec.fields = [
      field('title', sel('h1.report-title')),
      field('date', sel('dd.published'), [{ kind: 'date' }]),
      field('reportNumber', sel('dd.report-number'), [{ kind: 'regex', pattern: 'R-\\d+' }]),
      field('abstractNote', sel('p.summary')),
    ];
    spec.creators = [newCreator({ creatorType: 'author', selector: 'ul.authors li', attribute: '', split: '', nameFormat: 'firstLast', rules: [] })];
    const code = generateTranslator(spec).replace(/^\t/gm, '');
    for (const part of Object.values<string>(DEMO_CODE)) expect(code).toContain(part);
  });
});
