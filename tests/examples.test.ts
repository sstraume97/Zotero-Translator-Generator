// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The Regjeringen.no, Stortinget and Lovdata examples (specs in exampleSpecs.ts):
// generated code against fixtures, the preview, and round trips through the importer.

import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGeneratedFile } from '../src/lib/translatorFile';
import { generateTranslator } from '../src/lib/generator';
import { evaluate } from '../src/lib/evaluate';
import { importTranslator } from '../src/lib/importer';
import type { TranslatorSpec } from '../src/lib/model';
import { NOW } from './specs';
import { lovdataSpec, regjeringenSpec, stortingetSpec } from './exampleSpecs';
import { loadDoc, runTranslator, toPlain } from './harness';

async function runBoth(spec: TranslatorSpec, fixture: string, url: string) {
  const doc = loadDoc(fixture, url);
  const file = generateTranslator(spec, { now: NOW });
  const run = await runTranslator(file, doc, url);
  const preview = evaluate(spec, doc, url);
  return { file, run, preview, item: run.items[0] ? toPlain(run.items[0]) : null };
}

function expectSameAsPreview(item: any, preview: ReturnType<typeof evaluate>) {
  const expected = { ...preview.item };
  delete (expected as any).libraryCatalog;
  expect(item).toEqual(expected);
}

function expectRoundTrip(spec: TranslatorSpec) {
  const file = generateTranslator(spec, { now: NOW });
  const result = importTranslator(file);
  expect(result.warnings).toEqual([]);
  expect(result.complete).toBe(true);
  expect(generateTranslator(result.spec, { now: NOW })).toBe(file);
}

describe('Regjeringen.no: type from DC.Type, several attachments', () => {
  const NOU = 'https://www.regjeringen.no/no/dokumenter/nou-2026-6/id3162501/';
  const RUNDSKRIV = 'https://www.regjeringen.no/no/dokumenter/rundskriv-0126/id3166007/';
  const AKTUELT = 'https://www.regjeringen.no/no/aktuelt/felling-av-ulv-i-innlandet/id3169214/';

  it('saves a NOU as a book with series, all PDFs, Word and EPUB', async () => {
    const { run, item, preview } = await runBoth(regjeringenSpec(), 'regjeringen-nou.html', NOU);
    expect(run.detected).toBe('book');
    expect(preview.variant).toBe('NOU');
    expectSameAsPreview(item, preview);
    expect(item).toMatchObject({
      itemType: 'book',
      title: 'NOU 2026: 6 Den nye velferdskommunen',
      shortTitle: 'NOU 2026: 6',
      series: 'Norges offentlige utredninger',
      seriesNumber: '2026: 6',
      publisher: 'Helse- og omsorgsdepartementet',
      place: 'Oslo',
      date: '2026-05-28',
      language: 'nb',
      tags: [{ tag: 'Arbeidsliv' }, { tag: 'Forskning' }, { tag: 'Kultur' }],
    });
    expect(item.attachments.map((a: any) => a.title)).toEqual([
      'Snapshot',
      'Dokumentet i PDF format (9,1 MB)',
      'Vedlegg 1: Forskernotat (Rønning)',
      'Vedlegg 2: Forskernotat (Aastvedt og Western)',
      'Dokumentet i Word format (2,1 MB)',
      'Dokumentet i EPUB format',
    ]);
    expect(run.items[0].attachments[1].url).toBe('https://www.regjeringen.no/contentassets/abc123/no/pdfs/nou202620260006000dddpdfs.pdf');
    expect(item.attachments[4].mimeType).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });

  it('saves a rundskriv as a statute with the department as author', async () => {
    const { run, item, preview } = await runBoth(regjeringenSpec(), 'regjeringen-rundskriv.html', RUNDSKRIV);
    expect(run.detected).toBe('statute');
    expectSameAsPreview(item, preview);
    expect(item).toMatchObject({
      itemType: 'statute',
      nameOfAct: 'Rundskriv 01/26 Tilskuddssatser for tilskuddsberettigede anleggstyper for søknadsåret 2027',
      code: 'Rundskriv',
      dateEnacted: '2026-06-15',
      creators: [{ lastName: 'Kultur- og likestillingsdepartementet', creatorType: 'author', fieldMode: 1 }],
    });
    // statute has no publisher field; series fields only apply to NOU
    expect(item.publisher).toBeUndefined();
    expect(item.series).toBeUndefined();
    expect(item.attachments.map((a: any) => a.title)).toEqual(['Snapshot', 'Dokumentet som pdf-fil']);
  });

  it('falls back to a webpage for other pages', async () => {
    const { run, item, preview } = await runBoth(regjeringenSpec(), 'regjeringen-aktuelt.html', AKTUELT);
    expect(run.detected).toBe('webpage');
    expect(preview.variant).toBe('');
    expectSameAsPreview(item, preview);
    expect(item).toMatchObject({ itemType: 'webpage', title: 'Felling av ulv i Innlandet', date: '2026-07-20' });
    // "regjeringen.no" is removed by the replace clean-up, so no publisher is set
    expect(item.publisher).toBeUndefined();
  });

  it('round-trips through the importer', () => expectRoundTrip(regjeringenSpec()));
});

describe('Stortinget: type from URL, main PDF from a meta tag', () => {
  const INNST = 'https://www.stortinget.no/no/Saker-og-publikasjoner/Publikasjoner/Innstillinger/Stortinget/2025-2026/inns-202526-452s/';

  it('saves an innstilling as a bill with repeated DC.Subject tags and deduplicated PDFs', async () => {
    const { run, item, preview } = await runBoth(stortingetSpec(), 'stortinget-innst.html', INNST);
    expect(run.detected).toBe('bill');
    expectSameAsPreview(item, preview);
    expect(item).toMatchObject({
      itemType: 'bill',
      shortTitle: 'Innst. 452 S (2025–2026)',
      code: 'Innst. 452 S (2025–2026)',
      date: '2026-06-15',
      legislativeBody: 'Stortinget',
      url: INNST,
      creators: [{ lastName: 'næringskomiteen', creatorType: 'author', fieldMode: 1 }],
      tags: [{ tag: 'Forurensning' }, { tag: 'Jordbruk' }, { tag: 'Landbruk' }],
    });
    expect(run.items[0].attachments.map((a: any) => [a.title, a.url])).toEqual([
      ['Fulltekst (PDF)', 'https://www.stortinget.no/globalassets/pdf/innstillinger/stortinget/2025-2026/inns-202526-452s.pdf'],
      ['Vedlegg til innstillingen', 'https://www.stortinget.no/globalassets/pdf/innstillinger/stortinget/2025-2026/inns-202526-452s-vedlegg.pdf'],
    ]);
  });

  it('does not detect pages that match no rule', async () => {
    const { run, preview } = await runBoth(stortingetSpec(), 'stortinget-innst.html', 'https://www.stortinget.no/no/Hva-skjer-pa-Stortinget/');
    expect(run.detected).toBe(false);
    expect(preview.detected).toBe(false);
  });

  it('round-trips through the importer', () => expectRoundTrip(stortingetSpec()));
});

describe('Lovdata: values by label and joined history', () => {
  const LOV = 'https://lovdata.no/dokument/NL/lov/2005-05-20-28';

  it('reads a fact box by label and joins the amendment history', async () => {
    const { run, item, preview } = await runBoth(lovdataSpec(), 'lovdata-lov.html', LOV);
    expect(run.detected).toBe('statute');
    expectSameAsPreview(item, preview);
    expect(item).toMatchObject({
      itemType: 'statute',
      nameOfAct: 'Lov om straff (straffeloven)',
      shortTitle: 'Straffeloven',
      codeNumber: 'LOV-2005-05-20-28',
      dateEnacted: '2005-05-20',
      abstractNote: 'Straffeloven er en norsk lov som regulerer straff.',
      extra: 'Historie:\n– Jf. tidligere Almindelig borgerlig Straffelov 22 mai 1902 nr. 10.\n– Se lov 28 mai 2010 nr. 16.',
      language: 'no',
    });
  });

  it('falls back to <title> when og:title is missing (as on lovdata.no today)', async () => {
    const doc = loadDoc('lovdata-lov.html', LOV);
    doc.querySelector('meta[property="og:title"]')!.remove();
    const file = generateTranslator(lovdataSpec(), { now: NOW });
    const { items } = await runTranslator(file, doc, LOV);
    expect(items[0].nameOfAct).toBe('Lov om straff (straffeloven)');
    expect(evaluate(lovdataSpec(), doc, LOV).item.nameOfAct).toBe('Lov om straff (straffeloven)');
  });

  it('round-trips through the importer', () => expectRoundTrip(lovdataSpec()));
});

describe('Embedded Metadata variants', () => {
  it.each([
    ['Regjeringen.no', regjeringenSpec],
    ['Stortinget', stortingetSpec],
    ['Lovdata', lovdataSpec],
  ])('%s round-trips with EM as base (same variable names in several variant blocks)', (_name, make) => {
    const spec = make();
    spec.useEM = true;
    expectRoundTrip(spec);
  });
});

// `BUILD_EXAMPLES=1 npx vitest run tests/examples.test.ts` rewrites examples/*.js from the specs above
describe.runIf(process.env.BUILD_EXAMPLES)('examples/', () => {
  it('writes the example translators', () => {
    for (const [file, make] of [['Regjeringen.no (eksempel).js', regjeringenSpec], ['Stortinget (eksempel).js', stortingetSpec], ['Lovdata (eksempel).js', lovdataSpec]] as const) {
      const spec = make();
      spec.testUrls = [];
      writeFileSync(new URL(`../examples/${file}`, import.meta.url), buildGeneratedFile(spec, { embedSpec: true, now: NOW }));
    }
  });
});
