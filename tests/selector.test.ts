// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { describe, expect, it } from 'vitest';
import { candidates, isStableClass, looksLikeEMSource, metaTags, similarSelector, uniqueSelector } from '../src/lib/selector';
import { loadDoc } from './harness';

const doc = loadDoc('report.html', 'https://www.example.no/rapporter/veileder-om-autisme');
const list = loadDoc('list.html', 'https://www.example.no/rapporter');

describe('selectors', () => {
  it('filters presentational and hashed classes', () => {
    expect(isStableClass('publication-title')).toBe(true);
    expect(isStableClass('mt-4')).toBe(false);
    expect(isStableClass('css-1x2y3z')).toBe(false);
    expect(isStableClass('text-muted')).toBe(false);
    expect(isStableClass('d-flex')).toBe(false);
  });

  it('finds a unique selector that only matches the clicked element', () => {
    const h1 = doc.querySelector('h1')!;
    const sel = uniqueSelector(h1);
    expect(doc.querySelectorAll(sel)).toHaveLength(1);
    expect(doc.querySelector(sel)).toBe(h1);
    expect(sel).not.toContain('mt-4');
  });

  it('uses positions only when needed', () => {
    const second = doc.querySelectorAll('li.author')[1];
    const sel = uniqueSelector(second);
    expect(doc.querySelector(sel)).toBe(second);
    expect(doc.querySelectorAll(sel)).toHaveLength(1);
  });

  it('generalises to similar elements for lists', () => {
    const author = doc.querySelector('li.author')!;
    const sel = similarSelector(author);
    expect(doc.querySelectorAll(sel)).toHaveLength(2);
    expect(sel).not.toContain('css-');

    const link = list.querySelector('ul.results a')!;
    expect(list.querySelectorAll(similarSelector(link))).toHaveLength(3);
  });

  it('offers unique and similar candidates with match counts', () => {
    const c = candidates(doc.querySelector('li.author')!);
    expect(c.map((x) => x.kind)).toEqual(['unique', 'similar']);
    expect(c[0].matches).toBe(1);
    expect(c[1].matches).toBe(2);
  });

  it('lists meta tags and detects EM sources', () => {
    const tags = metaTags(doc);
    expect(tags.map((t) => t.key)).toEqual(['og:title', 'description']);
    expect(tags[0].selector).toBe('meta[property="og:title"]');
    expect(looksLikeEMSource(tags)).toBe(false);
    expect(looksLikeEMSource([{ key: 'citation_title', selector: '', value: 'x' }])).toBe(true);
  });
});
