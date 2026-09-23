// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { describe, expect, it } from 'vitest';
import { newSpec } from '../src/lib/model';
import { countMatches, pageReport, selectorUses } from '../src/lib/robustness';
import { regjeringenSpec } from './exampleSpecs';
import { loadDoc } from './harness';
import { field, sel } from './specs';

const NOU = 'https://www.regjeringen.no/no/dokumenter/nou-2026-6/id3162501/';
const AKTUELT = 'https://www.regjeringen.no/no/aktuelt/x/id1/';

describe('selector check', () => {
  it('lists every selector the spec uses, with fallbacks and rules', () => {
    const spec = regjeringenSpec();
    const uses = selectorUses(spec);
    const labels = uses.map((u) => u.label);
    // Type rules come first, then detection, fields, creators, tags and files
    expect(labels[0]).toBe('→ NOU');
    expect(labels).toContain('detectWeb');
    expect(labels).toContain('title');
    expect(labels).toContain('title (2)');
    expect(labels.some((l) => l.startsWith('attachments ('))).toBe(true);
    const shortTitle = uses.find((u) => u.label === 'shortTitle')!;
    expect(shortTitle.rules.length).toBe(3);
  });

  it('counts matches per page and skips uses for other types', () => {
    const spec = regjeringenSpec();
    const uses = selectorUses(spec);
    const i = (label: string) => uses.findIndex((u) => u.label === label);

    const nou = pageReport(spec, uses, loadDoc('regjeringen-nou.html', NOU), NOU);
    expect(nou.rule).toBe('NOU');
    expect(nou.counts[i('title')]).toBe(1);
    expect(nou.counts[i('shortTitle')]).toBe(1);

    const news = pageReport(spec, uses, loadDoc('regjeringen-aktuelt.html', AKTUELT), AKTUELT);
    expect(news.rule).toBe('');
    // shortTitle is only used for NOU, Proposisjon and Melding
    expect(news.counts[i('shortTitle')]).toBeUndefined();
    expect(news.counts[i('title')]).toBe(1);
  });

  it('reports 0 for missing elements and null for invalid selectors', () => {
    const spec = newSpec('https://example.org/');
    spec.fields = [field('title', sel('h1.nowhere')), field('date', sel('p[')), field('place', { kind: 'label', label: 'Sted' })];
    const uses = selectorUses(spec);
    const doc = loadDoc('report.html', 'https://example.org/rapporter/veileder-om-autisme');
    expect(uses.map((u) => countMatches(doc, u))).toEqual([0, null, 0]);
    expect(uses[2].selector).toBe('Label: Sted');
  });
});
