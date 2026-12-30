// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { describe, expect, it } from 'vitest';
import { importTranslator } from '../src/lib/importer';
import { generateTranslator } from '../src/lib/generator';
import { buildGeneratedFile, buildPreservedFile, parseTranslatorFile } from '../src/lib/translatorFile';
import type { TranslatorSpec } from '../src/lib/model';
import { reportSpec } from './specs';

const NOW = new Date(Date.UTC(2026, 8, 23, 10, 0, 0));
const opts = { now: NOW };

/** Spec without the random ids, for comparisons. */
function strip(spec: TranslatorSpec) {
  return {
    ...spec,
    fields: spec.fields.map(({ id, ...f }) => f),
    creators: spec.creators.map(({ id, ...c }) => c),
    attachments: { ...spec.attachments, files: spec.attachments.files.map(({ id, ...f }) => f) },
  };
}

describe('importTranslator', () => {
  it('round-trips files with an embedded spec exactly', () => {
    const spec = reportSpec();
    const file = buildGeneratedFile(spec, { ...opts, embedSpec: true });
    const result = importTranslator(file);
    expect(result.origin).toBe('embedded');
    expect(result.complete).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(result.spec).toEqual(spec);
  });

  it('keeps the embedded spec out of the executable code and test block', () => {
    const file = buildGeneratedFile(reportSpec(), { ...opts, embedSpec: true });
    const parsed = parseTranslatorFile(file);
    expect(parsed.code).not.toContain('TRANSLATOR GENERATOR SPEC');
    expect(parsed.testCases).toEqual([]);
  });

  it('survives `*/` inside spec values', () => {
    const spec = reportSpec();
    spec.fields[0].transforms = [{ kind: 'replace', pattern: '\\*/', replacement: '*/' }];
    const file = buildGeneratedFile(spec, { ...opts, embedSpec: true });
    expect(importTranslator(file).spec).toEqual(spec);
  });

  it('notices hand edits made after generation', () => {
    const file = buildGeneratedFile(reportSpec(), { ...opts, embedSpec: true });
    const edited = file.replace('item.complete();', 'item.extra = "x";\n\titem.complete();');
    const result = importTranslator(edited);
    expect(result.warnings).toContain('editedAfterGeneration');
    expect(result.complete).toBe(false);
  });

  it.each([
    ['plain scraping', false],
    ['Embedded Metadata', true],
  ])('recognises generated code without an embedded spec (%s)', (_name, useEM) => {
    const spec = reportSpec();
    spec.useEM = useEM;
    const file = generateTranslator(spec, opts);
    const result = importTranslator(file);
    expect(result.origin).toBe('parsed');
    expect(result.warnings).toEqual([]);
    expect(result.complete).toBe(true);
    // Regenerating from the recovered spec gives the same translator
    expect(generateTranslator(result.spec, opts)).toBe(file);
    expect(strip(result.spec)).toEqual({ ...strip(spec), testUrls: [] });
  });

  it('recognises common hand-written patterns and reports the rest', () => {
    const file = `{
	"translatorID": "abc",
	"label": "Hand Written",
	"creator": "Someone",
	"target": "^https://example\\\\.org/",
	"minVersion": "5.0",
	"maxVersion": "",
	"priority": 100,
	"inRepository": true,
	"translatorType": 4,
	"browserSupport": "gcsibv",
	"lastUpdated": "2024-01-01 00:00:00"
}

function detectWeb(doc, url) {
	if (url.includes('/article/')) {
		return 'journalArticle';
	}
	return false;
}

async function doWeb(doc, url) {
	await scrape(doc, url);
}

async function scrape(doc, url = doc.location.href) {
	let newItem = new Zotero.Item('journalArticle');
	newItem.title = text(doc, 'h1');
	newItem.publisher = 'ACME';
	newItem.pages = text(doc, '.pages', 2);
	newItem.volume = getVolume(doc);
	for (let a of doc.querySelectorAll('.author')) {
		newItem.creators.push(ZU.cleanAuthor(a.textContent, 'author', true));
	}
	newItem.complete();
}

function getVolume(doc) {
	return text(doc, '.vol');
}

/** BEGIN TEST CASES **/
var testCases = [
	{ "type": "web", "url": "https://example.org/article/1", "items": "multiple" }
]
/** END TEST CASES **/
`;
    const result = importTranslator(file);
    expect(result.origin).toBe('parsed');
    expect(result.spec.meta).toMatchObject({ label: 'Hand Written', translatorID: 'abc', target: '^https://example\\.org/' });
    expect(result.spec.itemType).toBe('journalArticle');
    expect(result.spec.detection.urlPattern).toBe('/article/');
    expect(result.spec.fields.map((f) => f.field)).toEqual(['title', 'publisher', 'volume']);
    // The helper only computes a value, so it is followed
    expect(result.spec.fields[2].source).toEqual({ kind: 'selector', selector: '.vol', attribute: '' });
    expect(result.spec.creators[0]).toMatchObject({ selector: '.author', creatorType: 'author', nameFormat: 'lastFirst' });
    expect(result.spec.testUrls).toEqual(['https://example.org/article/1']);
    expect(result.complete).toBe(false);
    expect(result.warnings).toEqual(['unrecognizedValue:pages']);

    // Preserving the code keeps it byte for byte and only rewrites header + tests
    const kept = buildPreservedFile(result.parsed, { ...result.spec, meta: { ...result.spec.meta, label: 'Renamed' } }, result.parsed.testCases, NOW);
    const reparsed = parseTranslatorFile(kept);
    expect(reparsed.header).toMatchObject({ label: 'Renamed', lastUpdated: '2026-09-23 10:00:00', translatorID: 'abc' });
    expect(reparsed.code.trim()).toBe(result.parsed.code.trim());
    expect(reparsed.testCases).toEqual(result.parsed.testCases);
  });

  it.each([
    ["url.indexOf('/a/') != -1", '/a/'],
    ["url.indexOf('/a/') > -1", '/a/'],
    ["url.indexOf('/a/') >= 0", '/a/'],
    ["url.indexOf('/a/') == -1", ''],
  ])('reads %s as a URL condition only when it means "contains"', (cond, expected) => {
    const file = `{"translatorID":"x","label":"X","translatorType":4}\nfunction detectWeb(doc, url) {\n\tif (${cond}) return 'book';\n\treturn false;\n}\n`;
    const result = importTranslator(file);
    expect(result.spec.detection.urlPattern).toBe(expected);
    if (!expected) expect(result.warnings).toContain('detectCondition');
  });

  it('reports syntax errors instead of throwing', () => {
    const result = importTranslator('{"translatorID":"x","label":"Broken","translatorType":4}\nfunction detectWeb( {');
    expect(result.warnings.some((w) => w.startsWith('syntaxError:'))).toBe(true);
  });
});
