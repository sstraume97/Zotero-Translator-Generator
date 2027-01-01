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
      // The committee, taken from the description with a regex
      creators: [{ lastName: 'Innovasjons- og samskapingsutvalget', creatorType: 'author', fieldMode: 1 }],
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

  it('sets shortTitle only when DC.Title has a subtitle', async () => {
    const doc = loadDoc('regjeringen-nou.html', NOU);
    doc.querySelector('meta[name="DC.Title"]')!.setAttribute('content', 'NOU 2026: 6');
    const file = generateTranslator(regjeringenSpec(), { now: NOW });
    const { items } = await runTranslator(file, doc, NOU);
    expect(items[0].shortTitle).toBeUndefined();
    expect(evaluate(regjeringenSpec(), doc, NOU).item.shortTitle).toBeUndefined();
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
      session: '2025–2026',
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

describe('Lovdata: labels, templates, tables, notes', () => {
  const LOV = 'https://lovdata.no/dokument/NL/lov/2005-05-20-28';
  const DOM = 'https://lovdata.no/dokument/HRSTR/avgjorelse/hr-2021-2580-a';

  it('puts the full title together and reads the fact box by label', async () => {
    const { run, item, preview } = await runBoth(lovdataSpec(), 'lovdata-lov.html', LOV);
    expect(run.detected).toBe('statute');
    expectSameAsPreview(item, preview);
    expect(item).toMatchObject({
      itemType: 'statute',
      nameOfAct: 'Lov 20. mai 2005 nr. 28 om straff (straffeloven)',
      creators: [{ lastName: 'Justis- og beredskapsdepartementet', creatorType: 'author', fieldMode: 1 }],
      shortTitle: 'Straffeloven',
      codeNumber: 'LOV-2005-05-20-28',
      dateEnacted: '2005-05-20',
      abstractNote: 'Straffeloven er en norsk lov som regulerer straff.',
      extra: 'Historie:\n– Jf. tidligere Almindelig borgerlig Straffelov 22 mai 1902 nr. 10.\n– Se lov 28 mai 2010 nr. 16.',
      language: 'no',
    });
  });

  it('leaves out an optional template part when its value is missing', async () => {
    const doc = loadDoc('lovdata-lov.html', LOV);
    doc.querySelector('dd')!.textContent = 'LOV-2005-05-20';
    const file = generateTranslator(lovdataSpec(), { now: NOW });
    const { items } = await runTranslator(file, doc, LOV);
    expect(items[0].nameOfAct).toBe('Lov 20. mai 2005 om straff (straffeloven)');
    expect(evaluate(lovdataSpec(), doc, LOV).item.nameOfAct).toBe('Lov 20. mai 2005 om straff (straffeloven)');
  });

  it('saves a court decision with the court from a table, judges, keywords and a note', async () => {
    const { run, item, preview } = await runBoth(lovdataSpec(), 'lovdata-dom.html', DOM);
    expect(run.detected).toBe('case');
    expectSameAsPreview(item, preview);
    expect(item).toMatchObject({
      itemType: 'case',
      caseName: 'HR-2021-2580-A',
      court: 'Norges Høyesterett',
      dateDecided: '2021-12-22',
      docketNumber: 'HR-2021-2580-A',
      tags: [{ tag: 'Strafferett' }, { tag: 'Grovt bedrageri' }, { tag: 'Reindrift' }, { tag: 'Tilbakebetalingsvedtak' }],
    });
    expect(item.abstractNote).toMatch(/^En tiltalt var dømt .*\(Sammendrag skrevet for testen\)$/);
    expect(item.creators.filter((c: any) => c.creatorType === 'author').map((c: any) => `${c.firstName} ${c.lastName}`)).toEqual([
      'Wenche Elizabeth Arntzen',
      'Erik Thyness',
      'Borgar Høgetveit Berg',
      'Knut H. Kallerud',
      'Hilde Indreberg',
    ]);
    expect(item.creators.filter((c: any) => c.creatorType === 'counsel')).toHaveLength(1);
    expect(item.notes).toHaveLength(1);
    expect(item.notes[0].note).toMatch(/^<h2>Henvisninger i teksten<\/h2><p>Grunnlova \(nynorsk\) \(1814\) §95, §96<br>Straffeloven \(1902\) §34<br>/);
  });

  it('keeps an unknown court code (table value not found)', async () => {
    const url = 'https://lovdata.no/dokument/TRSTR/avgjorelse/tnhed-2021-1234';
    const doc = loadDoc('lovdata-dom.html', url);
    const file = generateTranslator(lovdataSpec(), { now: NOW });
    const { items } = await runTranslator(file, doc, url);
    expect(items[0].court).toBe('tnhed');
    expect(evaluate(lovdataSpec(), doc, url).item.court).toBe('tnhed');
  });

  it('round-trips through the importer', () => expectRoundTrip(lovdataSpec()));
});

describe('Lovdata court decision round trip', () => {
  it('reads tables, templates, formatted dates, value creators and notes back', () => {
    const file = generateTranslator(lovdataSpec(), { now: NOW });
    const { spec } = importTranslator(file);
    expect(spec.notes).toHaveLength(1);
    expect(spec.notes[0].title).toBe('Henvisninger i teksten');
    expect(spec.tags.from).toBe('value');
    const court = spec.fields.find((f) => f.field === 'court')!;
    expect(court.transforms[1]).toMatchObject({ kind: 'map', name: 'DOMSTOLER', unmatched: 'keep' });
    const title = spec.fields.find((f) => f.source.kind === 'template')!;
    expect(title.source.kind === 'template' && title.source.parts.map((p) => p.name)).toEqual(['type', 'dato', 'nr', 'tittel']);
  });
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
