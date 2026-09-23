// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { describe, expect, it } from 'vitest';
import { uid } from '../src/lib/model';
import { LIST, NOW, PAGE, reportSpec } from './specs';
import { generateTranslator, fileName, invalidPatterns } from '../src/lib/generator';
import { evaluate } from '../src/lib/evaluate';
import { fieldsFor } from '../src/lib/schema';
import { parseTranslatorFile } from '../src/lib/translatorFile';
import { loadDoc, runTranslator, toPlain } from './harness';

describe('generateTranslator', () => {
  it('writes a valid header and follows the web template structure', () => {
    const file = generateTranslator(reportSpec(), { itemFields: fieldsFor('report'), now: NOW });
    const parsed = parseTranslatorFile(file);
    expect(parsed.header).toMatchObject({
      translatorID: '00000000-0000-4000-8000-000000000000',
      label: 'Eksempeldirektoratet',
      creator: 'Test Person',
      target: '^https?://(www\\.)?example\\.no/',
      translatorType: 4,
      browserSupport: 'gcsibv',
      lastUpdated: '2026-09-23 10:00:00',
    });
    expect(file).toContain('Copyright © 2026 Test Person');
    for (const fn of ['function detectWeb(doc, url)', 'function getSearchResults(doc, checkOnly)', 'async function doWeb(doc, url)', 'async function scrape(doc, url = doc.location.href)']) {
      expect(file).toContain(fn);
    }
    expect(file).toContain('/** BEGIN TEST CASES **/\nvar testCases = []\n/** END TEST CASES **/');
  });

  it('produces code that yields the same item as the live preview', async () => {
    const spec = reportSpec();
    const doc = loadDoc('report.html', PAGE);
    const file = generateTranslator(spec, { itemFields: fieldsFor('report'), now: NOW });
    const { detected, items } = await runTranslator(file, doc, PAGE);

    expect(detected).toBe('report');
    expect(items).toHaveLength(1);
    const preview = evaluate(spec, doc, PAGE, new Set(fieldsFor('report'))).item;
    const actual = toPlain(items[0]);
    // libraryCatalog is added by Zotero after translation, not by the translator
    delete (preview as any).libraryCatalog;
    expect(actual).toEqual(preview);

    expect(actual).toMatchObject({
      title: 'Veileder om autisme',
      date: '2024-03-12',
      reportNumber: 'IS-3021',
      ISBN: '9788280811234',
      institution: "Eksempel's direktorat",
      url: PAGE,
      creators: [
        { firstName: 'Kari', lastName: 'Nordmann', creatorType: 'author' },
        { firstName: 'Ola', lastName: 'Normann', creatorType: 'author' },
        { firstName: 'Per', lastName: 'Hansen', creatorType: 'editor' },
        { firstName: 'Anne', lastName: 'Berg', creatorType: 'editor' },
      ],
      tags: [{ tag: 'Autisme' }, { tag: 'Tjenester' }],
    });
    expect(items[0].attachments[1]).toMatchObject({ url: 'https://www.example.no/filer/veileder.pdf', mimeType: 'application/pdf' });
  });

  it('handles list pages via getSearchResults', async () => {
    const spec = reportSpec();
    const list = loadDoc('list.html', LIST);
    const page = loadDoc('report.html', PAGE);
    const file = generateTranslator(spec, { itemFields: fieldsFor('report'), now: NOW });
    const result = await runTranslator(file, list, LIST, {
      pages: {
        [PAGE]: page,
        'https://www.example.no/rapporter/arsrapport-2023': page,
        'https://www.example.no/rapporter/kartlegging': page,
      },
    });
    expect(result.detected).toBe('multiple');
    expect(result.items).toHaveLength(3);
    expect(evaluate(spec, list, LIST, new Set(fieldsFor('report'))).detected).toBe('multiple');
  });

  it('overrides only found values on top of Embedded Metadata', async () => {
    const spec = reportSpec();
    spec.useEM = true;
    spec.attachments.snapshot = false;
    spec.fields.push({ id: uid(), field: 'seriesTitle', source: { kind: 'selector', selector: '.does-not-exist', attribute: '' }, transforms: [] });
    const doc = loadDoc('report.html', PAGE);
    const file = generateTranslator(spec, { itemFields: fieldsFor('report'), now: NOW });
    expect(file).toContain("em.itemType = 'report';");
    const { items } = await runTranslator(file, doc, PAGE, { emFields: { seriesTitle: 'Fra EM', creators: [{ lastName: 'EM' }] } });
    expect(items).toHaveLength(1);
    expect(items[0].itemType).toBe('report');
    expect(items[0].seriesTitle).toBe('Fra EM');
    expect(items[0].title).toBe('Veileder om autisme');
    expect(items[0].date).toBe('2024-03-12');
    expect(items[0].creators).toHaveLength(4);
    expect(items[0].attachments.map((a: any) => a.title)).toEqual(['Full Text PDF']);
  });

  it('escapes quotes, slashes and newlines in literals', async () => {
    const spec = reportSpec();
    spec.fields = [
      { id: uid(), field: 'title', source: { kind: 'constant', value: "a'b\\c\nd" }, transforms: [{ kind: 'replace', pattern: 'a/b|\'', replacement: "x'y" }] },
    ];
    spec.detection = { urlPattern: 'rapporter/veileder', selector: '' };
    const doc = loadDoc('report.html', PAGE);
    const file = generateTranslator(spec, { itemFields: fieldsFor('report'), now: NOW });
    const { items } = await runTranslator(file, doc, PAGE);
    expect(items[0].title).toBe("ax'yb\\c\nd");
  });

  it('chains transforms with correct precedence and minimal parentheses', async () => {
    const spec = reportSpec();
    spec.fields = [
      {
        id: uid(),
        field: 'reportNumber',
        source: { kind: 'selector', selector: 'dd.report-number', attribute: '' },
        transforms: [{ kind: 'regex', pattern: 'IS-(\\d+)' }, { kind: 'prefix', value: 'IS ' }, { kind: 'suffix', value: '/2024' }],
      },
      {
        id: uid(),
        field: 'date',
        source: { kind: 'selector', selector: 'dd.published', attribute: '' },
        transforms: [{ kind: 'date' }, { kind: 'replace', pattern: '-', replacement: '.' }],
      },
    ];
    const doc = loadDoc('report.html', PAGE);
    const file = generateTranslator(spec, { itemFields: fieldsFor('report'), now: NOW });
    expect(file).toContain(`(ZU.trimInternal(text(doc, 'dd.report-number')).match(/IS-(\\d+)/) || [])[1] || ''`);
    const { items } = await runTranslator(file, doc, PAGE);
    expect(items[0].reportNumber).toBe('IS 3021/2024');
    expect(items[0].date).toBe('2024.03.12');
    const preview = evaluate(spec, doc, PAGE, new Set(fieldsFor('report'))).item;
    expect(preview.reportNumber).toBe('IS 3021/2024');
    expect(preview.date).toBe('2024.03.12');
  });

  it('uses the first mapping when a field is mapped twice, like the preview', async () => {
    const spec = reportSpec();
    spec.useEM = true;
    spec.fields.push({ id: uid(), field: 'title', source: { kind: 'constant', value: 'Second' }, transforms: [] });
    const doc = loadDoc('report.html', PAGE);
    const file = generateTranslator(spec, { itemFields: fieldsFor('report'), now: NOW });
    const scrape = file.slice(file.indexOf('async function scrape'));
    expect(scrape.match(/let title =/g)).toHaveLength(1);
    const { items } = await runTranslator(file, doc, PAGE);
    expect(items[0].title).toBe('Veileder om autisme');
    expect(evaluate(spec, doc, PAGE, new Set(fieldsFor('report'))).item.title).toBe('Veileder om autisme');
  });

  it('makes safe file names', () => {
    const spec = reportSpec();
    spec.meta.label = 'Foo: Bar/Baz';
    expect(fileName(spec)).toBe('Foo_ Bar_Baz.js');
  });
});

describe('invalid regular expressions', () => {
  it('never throw while generating and are reported', () => {
    const spec = reportSpec();
    spec.detection.urlPattern = '/rapporter/(';
    spec.creators[1].split = '[';
    spec.fields[3].transforms = [{ kind: 'regex', pattern: 'IS-(\d+' }];
    const file = generateTranslator(spec, { itemFields: fieldsFor('report'), now: NOW });
    expect(file).toContain("new RegExp('/rapporter/(').test(url)");
    expect(file).toContain("new RegExp('[', 'i')");
    expect(invalidPatterns(spec)).toEqual(['/rapporter/(', '[', 'IS-(\d+']);
    expect(invalidPatterns(reportSpec())).toEqual([]);
    // The preview reports the transform error on the field instead of throwing
    const doc = loadDoc('report.html', PAGE);
    const ev = evaluate(spec, doc, PAGE, new Set(fieldsFor('report')));
    expect(ev.fields[3].error).toBeTruthy();
    expect(ev.detected).toBe(false);
  });
});
