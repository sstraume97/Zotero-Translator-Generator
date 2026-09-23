// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The 0.5.0 features: templates, lookup tables, date formatting, JSON-LD, conditional
// fields, creators and tags from one value with clean-up, and notes. Each is checked
// in the generated code (run in the harness), in the preview, and through the importer.

import { describe, expect, it } from 'vitest';
import { evaluate, fillTemplate, formatDate, valueFromJsonLd } from '../src/lib/evaluate';
import { generateTranslator, invalidPatterns } from '../src/lib/generator';
import { importTranslator } from '../src/lib/importer';
import { migrateSpec, newCreator, newSpec, newTagConfig, tableName, templateNames, uid, type TranslatorSpec } from '../src/lib/model';
import { loadDoc, runTranslator, toPlain } from './harness';
import { field, NOW, sel } from './specs';

const URL = 'https://journal.example.org/articles/reindeer';
const jsonld = (path: string) => ({ kind: 'jsonld' as const, path });

function kitchenSink(): TranslatorSpec {
  const spec = newSpec(URL, 'Test Person');
  spec.meta.translatorID = '11111111-2222-4333-8444-555555555555';
  spec.meta.label = 'Example Journal';
  spec.itemType = 'journalArticle';
  spec.fields = [
    field('title', jsonld('headline')),
    field('date', jsonld('datePublished'), [{ kind: 'formatDate', locale: 'en' }]),
    field('publicationTitle', jsonld('isPartOf.name')),
    field('ISSN', jsonld('isPartOf.issn')),
    field('pages', jsonld('pageStart')),
    // Unknown values give an empty field
    field('extra', sel('p.type'), [{ kind: 'map', name: 'Types', entries: [['Research article', 'Type: research'], ['Review', 'Type: review']], unmatched: 'empty' }]),
    // Only when the page does NOT say "Retracted"
    field('shortTitle', { kind: 'template', template: '{title} [({year})]', parts: [
      { name: 'title', source: jsonld('headline'), fallbacks: [], transforms: [{ kind: 'regex', pattern: '^A study of (.+)$' }] },
      { name: 'year', source: jsonld('datePublished'), fallbacks: [], transforms: [{ kind: 'regex', pattern: '^\\d{4}' }] },
    ] }, [], { condition: { source: sel('p.status'), pattern: 'retracted', negate: true } }),
    field('archive', { kind: 'constant', value: 'Example' }, [], { condition: { source: sel('p.status'), pattern: 'retracted', negate: false } }),
  ];
  spec.creators = [
    newCreator({ creatorType: 'author', from: 'value', value: jsonld('author.name'), split: ';' }),
    newCreator({
      creatorType: 'editor',
      from: 'value',
      value: sel('p.editors'),
      split: ';',
      transforms: [{ kind: 'replace', pattern: '^(Edited by:\\s*)?(Dr\\.|Prof\\.)\\s*', replacement: '' }],
      nameFormat: 'firstLast',
    }),
    newCreator({ creatorType: 'contributor', from: 'value', value: { kind: 'constant', value: 'Example Lab' }, nameFormat: 'single' }),
    newCreator({ creatorType: 'contributor', from: 'value', value: { kind: 'constant', value: 'Second Lab' }, nameFormat: 'single' }),
  ];
  spec.tags = newTagConfig({ from: 'value', value: jsonld('keywords'), split: ';', transforms: [{ kind: 'titleCase' }] });
  spec.notes = [
    { id: uid(), title: 'References & sources', source: sel('div.refs'), fallbacks: [], transforms: [{ kind: 'replace', pattern: '\\s*\\|\\s*', replacement: '\n' }], rules: [] },
    { id: uid(), title: '', source: { kind: 'label', label: 'Nowhere' }, fallbacks: [jsonld('description'), { kind: 'constant', value: 'No <description>' }], transforms: [], rules: [] },
  ];
  spec.attachments.snapshot = false;
  return spec;
}

describe('helpers', () => {
  it('fills templates and drops optional parts with empty values', () => {
    expect(fillTemplate('Lov {dato} [nr. {nr}] {tittel}', { dato: '20. mai 2005', nr: '28', tittel: 'om straff' })).toBe('Lov 20. mai 2005 nr. 28 om straff');
    expect(fillTemplate('Lov {dato} [nr. {nr}] {tittel}', { dato: '20. mai 2005', nr: '', tittel: 'om straff' })).toBe('Lov 20. mai 2005 om straff');
    // A missing required part only collapses the space
    expect(fillTemplate('{a} {b} {c}', { a: 'A', c: 'C' })).toBe('A C');
    expect(fillTemplate('[{a}]', {})).toBe('');
    expect(templateNames('{type} {dato} [nr. {nr}] {dato}')).toEqual(['type', 'dato', 'nr']);
  });

  it('writes dates out in Norwegian and English', () => {
    expect(formatDate('2005-05-20', 'nb')).toBe('20. mai 2005');
    expect(formatDate('2005-05-20', 'en')).toBe('May 20, 2005');
    expect(formatDate('2005-05', 'nb')).toBe('mai 2005');
    expect(formatDate('2005', 'en')).toBe('2005');
    expect(formatDate('not a date', 'nb')).toBe('not a date');
  });

  it('reads JSON-LD paths through @graph and arrays, skipping invalid scripts', () => {
    const doc = loadDoc('jsonld.html', URL);
    expect(valueFromJsonLd(doc, 'headline')).toBe('A study of reindeer herding');
    expect(valueFromJsonLd(doc, 'author.name')).toBe('Ellen Anne Sara; Nils Isak Eira');
    expect(valueFromJsonLd(doc, 'isPartOf.issn')).toBe('1234-5678');
    expect(valueFromJsonLd(doc, 'pageStart')).toBe('17');
    expect(valueFromJsonLd(doc, 'nothing.here')).toBe('');
  });

  it('makes table names valid in code', () => {
    expect(tableName('Domstoler')).toBe('DOMSTOLER');
    expect(tableName('Åpne typer')).toBe('APNE_TYPER');
    expect(tableName('1st')).toBe('T_1ST');
    expect(tableName('')).toBe('TABLE');
  });
});

describe('generated code, preview and importer', () => {
  it('gives the same item in the generated code and the preview', async () => {
    const spec = kitchenSink();
    const doc = loadDoc('jsonld.html', URL);
    const file = generateTranslator(spec, { now: NOW });
    const { items } = await runTranslator(file, doc, URL);
    const item = toPlain(items[0]);
    const preview = evaluate(spec, doc, URL).item;
    delete (preview as any).libraryCatalog;
    expect(item).toEqual(preview);
    expect(item).toMatchObject({
      title: 'A study of reindeer herding',
      date: 'March 12, 2024',
      publicationTitle: 'Example Journal',
      ISSN: '1234-5678',
      pages: '17',
      extra: 'Type: research',
      shortTitle: 'reindeer herding (2024)',
      tags: [{ tag: 'Reindeer' }, { tag: 'Sápmi' }],
    });
    expect(item.archive).toBeUndefined();
    expect(item.creators.map((c: any) => [c.creatorType, c.firstName, c.lastName])).toEqual([
      ['author', 'Ellen Anne', 'Sara'],
      ['author', 'Nils Isak', 'Eira'],
      ['editor', 'Kari', 'Nordmann'],
      ['editor', 'Ola', 'Nordmann'],
      ['contributor', undefined, 'Example Lab'],
      ['contributor', undefined, 'Second Lab'],
    ]);
    expect(item.notes).toEqual([
      { note: '<h2>References &amp; sources</h2><p>Ref. one<br>Ref. two</p>' },
      { note: '<p>No &lt;description&gt;</p>' },
    ]);
  });

  it('uses separate variables for values of the same kind', () => {
    const file = generateTranslator(kitchenSink(), { now: NOW });
    expect(file).toContain('let contributorName = ');
    expect(file).toContain('let contributorName2 = ');
    expect(file).toContain('let note = ');
    expect(file).toContain('let note2 = ');
    expect(file).toContain("var TYPES = {\n\t'Research article': 'Type: research',\n\tReview: 'Type: review'\n};");
    expect(file).toContain("if (!/retracted/i.test(ZU.trimInternal(text(doc, 'p.status')))) {");
  });

  it('applies a condition when it is met', async () => {
    const doc = loadDoc('jsonld.html', URL);
    doc.querySelector('p.status')!.textContent = 'Retracted';
    const spec = kitchenSink();
    const { items } = await runTranslator(generateTranslator(spec, { now: NOW }), doc, URL);
    expect(items[0].archive).toBe('Example');
    expect(items[0].shortTitle).toBeUndefined();
    expect(evaluate(spec, doc, URL).item).toMatchObject({ archive: 'Example' });
  });

  it.each([false, true])('round-trips through the importer (EM: %s)', (useEM) => {
    const spec = kitchenSink();
    spec.useEM = useEM;
    const file = generateTranslator(spec, { now: NOW });
    const result = importTranslator(file.replace(/\/\*\* BEGIN TRANSLATOR GENERATOR SPEC[\s\S]*?\*\*\/\n?/, ''));
    expect(result.warnings).toEqual([]);
    expect(result.complete).toBe(true);
    expect(generateTranslator(result.spec, { now: NOW })).toBe(file);
  });

  it('gives two different tables with the same name different names', () => {
    const spec = kitchenSink();
    spec.fields.push(field('rights', sel('p.type'), [{ kind: 'map', name: 'Types', entries: [['x', 'y']], unmatched: 'keep' }]));
    const file = generateTranslator(spec, { now: NOW });
    expect(file).toContain('var TYPES = {');
    expect(file).toContain('var TYPES_2 = {');
    // The settings keep the name the user typed
    expect(spec.fields.at(-1)!.transforms[0]).toMatchObject({ name: 'Types' });
  });
});

describe('sources that have not been picked yet', () => {
  it('leaves out fields without a source and reads empty template parts as empty', async () => {
    const spec = kitchenSink();
    spec.fields.unshift(field('title', sel('')));
    spec.fields.push(field('rights', { kind: 'template', template: '{a} [({b})]', parts: [
      { name: 'a', source: { kind: 'constant', value: 'CC BY' }, fallbacks: [], transforms: [] },
      { name: 'b', source: sel(''), fallbacks: [], transforms: [] },
    ] }));
    spec.fields.push(field('archiveLocation', sel(''), [], { fallbacks: [sel('p.type')] }));
    const file = generateTranslator(spec, { now: NOW });
    expect(file).not.toContain("text(doc, '')");
    const doc = loadDoc('jsonld.html', URL);
    const { items } = await runTranslator(file, doc, URL);
    // The empty title mapping is skipped, so the JSON-LD title mapping after it is used
    expect(items[0].title).toBe('A study of reindeer herding');
    expect(items[0].rights).toBe('CC BY');
    expect(items[0].archiveLocation).toBe('Research article');
    const preview = evaluate(spec, doc, URL).item;
    expect([preview.title, preview.rights, preview.archiveLocation]).toEqual(['A study of reindeer herding', 'CC BY', 'Research article']);
  });
});

describe('settings', () => {
  it('reports invalid patterns in conditions and name clean-ups', () => {
    const spec = kitchenSink();
    spec.fields[6].condition!.pattern = '(';
    spec.creators[1].transforms = [{ kind: 'regex', pattern: '[' }];
    expect(invalidPatterns(spec)).toEqual(['(', '[']);
  });

  it('migrates version 2 settings', () => {
    const v2 = {
      version: 2,
      creators: [{ id: 'c', creatorType: 'author', selector: 'li', attribute: '', split: '', nameFormat: 'firstLast', rules: [] }],
      tags: { selector: 'a.tag', attribute: '', split: '' },
    };
    const spec = migrateSpec(v2);
    expect(spec.version).toBe(3);
    expect(spec.creators[0]).toMatchObject({ from: 'elements', selector: 'li', transforms: [] });
    expect(spec.tags).toMatchObject({ from: 'elements', selector: 'a.tag', transforms: [] });
    expect(spec.notes).toEqual([]);
  });
});
