// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Specs that rebuild the Regjeringen.no, Stortinget and Lovdata translators
// (multiple document types, several attachments) with the 0.3.0 features.

import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGeneratedFile } from '../src/lib/translatorFile';
import { generateTranslator } from '../src/lib/generator';
import { evaluate } from '../src/lib/evaluate';
import { importTranslator } from '../src/lib/importer';
import { newFileAttachment, newSpec, uid, type TranslatorSpec, type TypeRule } from '../src/lib/model';
import { field, NOW, sel } from './specs';
import { loadDoc, runTranslator, toPlain } from './harness';

const meta = (name: string) => sel(`meta[name="${name}"]`, 'content');
const og = (prop: string) => sel(`meta[property="${prop}"]`, 'content');
const rule = (name: string, itemType: string, condition: TypeRule['condition']): TypeRule => ({ id: uid(), name, itemType, condition });

export function regjeringenSpec(): TranslatorSpec {
  const spec = newSpec('https://www.regjeringen.no/', 'Sondre Bogen-Straume');
  spec.meta.translatorID = 'b7e3c1a2-5d4f-4e6a-9c8b-1f2e3d4c5b6a';
  spec.meta.label = 'Regjeringen.no (eksempel)';
  spec.meta.target = '^https?://www\\.regjeringen\\.no/';
  spec.detection.selector = 'meta[name="DC.Title"]';
  const dcType = meta('DC.Type');
  const nou = rule('NOU', 'book', { kind: 'value', source: dcType, pattern: '^nou$' });
  const prop = rule('Proposisjon', 'book', { kind: 'value', source: dcType, pattern: '^(budsjett)?proposisjon$' });
  const meld = rule('Melding', 'book', { kind: 'value', source: dcType, pattern: '^(melding til stortinget|stortingsmelding)$' });
  const rundskriv = rule('Rundskriv', 'statute', { kind: 'value', source: dcType, pattern: '^(rundskriv|instruks|kongelig ?resolusjon|reglement|forskrift)$' });
  const dokument = rule('Dokument', 'document', { kind: 'value', source: dcType, pattern: '^(tolkningsuttalelse|retningslinjer?|veiledning|rapport|brev)$' });
  spec.typeRules = [nou, prop, meld, rundskriv, dokument];
  spec.itemType = 'webpage';
  const books = [nou.id, prop.id, meld.id];
  spec.fields = [
    field('title', meta('DC.Title'), [{ kind: 'replace', pattern: '\\s+-\\s+', replacement: ' ' }], { fallbacks: [og('og:title')] }),
    field('shortTitle', og('og:title'), [], { rules: books }),
    field('series', { kind: 'constant', value: 'Norges offentlige utredninger' }, [], { rules: [nou.id] }),
    field('seriesNumber', og('og:title'), [{ kind: 'regex', pattern: '^NOU\\s+(\\d{4}:\\s*\\d+)' }], { rules: [nou.id] }),
    field('publisher', meta('DC.Creator'), [{ kind: 'replace', pattern: '^regjeringen\\.no$', replacement: '' }]),
    field('code', meta('DC.Type'), [], { rules: [rundskriv.id] }),
    field('type', meta('DC.Type'), [], { rules: [dokument.id] }),
    field('place', { kind: 'constant', value: 'Oslo' }),
    field('date', meta('DC.Date')),
    field('language', meta('DC.Language'), [{ kind: 'regex', pattern: '^[a-z]+' }]),
    field('abstractNote', meta('DC.Description')),
  ];
  spec.creators = [
    { id: uid(), creatorType: 'author', selector: 'meta[name="DC.Creator"]', attribute: 'content', split: '', nameFormat: 'single', rules: [rundskriv.id] },
  ];
  spec.tags = { selector: 'meta[name="DC.Subject"]', attribute: 'content', split: ',' };
  const assets = 'a[href*="/contentassets/"]';
  spec.attachments.files = [
    newFileAttachment({ selector: assets, urlFilter: '\\.pdf$', kind: 'pdf', titleFrom: 'text', title: 'Fulltekst PDF' }),
    newFileAttachment({ selector: assets, urlFilter: '\\.pdf$', kind: 'pdf', titleFrom: 'text', title: 'Vedlegg PDF', all: true, rules: [nou.id] }),
    newFileAttachment({ selector: assets, urlFilter: '\\.docx$', kind: 'word', titleFrom: 'text' }),
    newFileAttachment({ selector: assets, urlFilter: '\\.epub$', kind: 'epub', titleFrom: 'text' }),
  ];
  return spec;
}

export function stortingetSpec(): TranslatorSpec {
  const spec = newSpec('https://www.stortinget.no/', 'Sondre Bogen-Straume');
  spec.meta.translatorID = 'c4d5e6f7-8a9b-4c0d-9e1f-2a3b4c5d6e7f';
  spec.meta.label = 'Stortinget (eksempel)';
  spec.meta.target = '^https?://www\\.stortinget\\.no/no/Saker-og-publikasjoner/';
  const lovvedtak = rule('Lovvedtak', 'statute', { kind: 'url', pattern: '/Beslutninger/(Lovvedtak|Odelstinget)/' });
  const innst = rule('Innstilling', 'bill', { kind: 'url', pattern: '/Innstillinger/' });
  const anm = rule('Lovanmerkning', 'bill', { kind: 'url', pattern: '/Lovanmerkninger/' });
  spec.typeRules = [lovvedtak, innst, anm];
  spec.ruleFallback = 'none';
  spec.itemType = 'bill';
  const reference = (extra: object) => field('code', meta('TITLE'), [{ kind: 'replace', pattern: '(\\d{4})-(\\d{4})', replacement: '$1–$2' }], extra);
  spec.fields = [
    field('title', meta('DC.Title'), [], { fallbacks: [og('og:title')] }),
    { ...reference({ rules: [innst.id, anm.id] }), field: 'shortTitle' },
    reference({ rules: [innst.id, lovvedtak.id] }),
    field('date', meta('DC.Date'), [{ kind: 'regex', pattern: '^\\d{4}-\\d{2}-\\d{2}' }]),
    field('legislativeBody', { kind: 'constant', value: 'Stortinget' }, [], { rules: [innst.id, anm.id] }),
    field('language', meta('DC.Language')),
    field('url', meta('DC.Identifier'), [], { fallbacks: [{ kind: 'url' }] }),
  ];
  spec.creators = [{ id: uid(), creatorType: 'author', selector: 'meta[name="DC.Publisher"]', attribute: 'content', split: '', nameFormat: 'single', rules: [] }];
  spec.tags = { selector: 'meta[name="DC.Subject"]', attribute: 'content', split: '' };
  spec.attachments = {
    snapshot: false,
    files: [
      newFileAttachment({ selector: 'meta[name="MA.Pdf-url"]', attribute: 'content', kind: 'pdf', title: 'Fulltekst (PDF)' }),
      newFileAttachment({ selector: 'a[href*="/globalassets/"]', urlFilter: '\\.pdf$', kind: 'pdf', titleFrom: 'text', title: 'PDF', all: true }),
    ],
  };
  return spec;
}

export function lovdataSpec(): TranslatorSpec {
  const spec = newSpec('https://lovdata.no/', 'Sondre Bogen-Straume');
  spec.meta.translatorID = 'd1e2f3a4-b5c6-4d7e-8f9a-0b1c2d3e4f5a';
  spec.meta.label = 'Lovdata (eksempel)';
  const lov = rule('Lov', 'statute', { kind: 'url', pattern: '/(lov|forskrift)/\\d{4}-\\d{2}-\\d{2}' });
  const dom = rule('Avgjørelse', 'case', { kind: 'url', pattern: '/avgjorelse/[a-z]+-\\d{4}' });
  spec.typeRules = [lov, dom];
  spec.itemType = 'webpage';
  spec.fields = [
    // og:title has disappeared from lovdata.no; fall back to <title> without " - Lovdata"
    field('title', og('og:title'), [{ kind: 'replace', pattern: '\\s*[-–|]\\s*Lovdata\\s*$', replacement: '' }], { fallbacks: [sel('title')] }),
    field('shortTitle', { kind: 'label', label: 'Korttittel' }, [{ kind: 'replace', pattern: '\\s*[–-]\\s*\\w+\\.\\s*$', replacement: '' }], { rules: [lov.id] }),
    field('codeNumber', { kind: 'label', label: 'Dato' }, [], { rules: [lov.id] }),
    field('dateEnacted', { kind: 'label', label: 'Dato' }, [{ kind: 'regex', pattern: '\\d{4}-\\d{2}-\\d{2}' }], { rules: [lov.id] }),
    field('abstractNote', { kind: 'selector', selector: '.dokument-intro.snl-summary', attribute: '', exclude: 'h2, .snl-lastchanged, .snl-readmore' }),
    field('extra', { kind: 'selector', selector: 'p.morTag_mf', attribute: '', all: true, join: '\n' }, [{ kind: 'prefix', value: 'Historie:\n' }], { rules: [lov.id] }),
    field('language', { kind: 'constant', value: 'no' }),
  ];
  return spec;
}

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
