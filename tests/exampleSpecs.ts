// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Specs that rebuild the Regjeringen.no, Stortinget and Lovdata translators
// (multiple document types, several attachments), shared by the tests.

import { newCreator, newFileAttachment, newSpec, newTagConfig, uid, type TemplatePart, type Transform, type TranslatorSpec, type TypeRule, type ValueSource } from '../src/lib/model';
import { field, sel } from './specs';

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
    // The document number, only when DC.Title has a subtitle ("NOU 2026: 6 - Den nye …")
    field('shortTitle', og('og:title'), [], { rules: books, condition: { source: meta('DC.Title'), pattern: ' - ', negate: false } }),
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
    newCreator({ creatorType: 'author', selector: 'meta[name="DC.Creator"]', attribute: 'content', split: '', nameFormat: 'single', rules: [rundskriv.id] }),
    // The committee behind a NOU, from the description ("Innovasjons- og samskapingsutvalget ble oppnevnt …")
    newCreator({
      creatorType: 'author',
      from: 'value',
      value: meta('DC.Description'),
      transforms: [{ kind: 'regex', pattern: '([A-ZÆØÅ][a-zæøåA-ZÆØÅ\\s-]+(?:utvalget|kommisjonen|komiteen|rådet|gruppen))' }],
      nameFormat: 'single',
      rules: [nou.id],
    }),
  ];
  spec.tags = newTagConfig({ selector: 'meta[name="DC.Subject"]', attribute: 'content', split: ',' });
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
    field('session', meta('TITLE'), [{ kind: 'regex', pattern: '\\((\\d{4}-\\d{4})\\)' }, { kind: 'replace', pattern: '-', replacement: '–' }], { rules: [innst.id] }),
    field('date', meta('DC.Date'), [{ kind: 'regex', pattern: '^\\d{4}-\\d{2}-\\d{2}' }]),
    field('legislativeBody', { kind: 'constant', value: 'Stortinget' }, [], { rules: [innst.id, anm.id] }),
    field('language', meta('DC.Language')),
    field('url', meta('DC.Identifier'), [], { fallbacks: [{ kind: 'url' }] }),
  ];
  spec.creators = [newCreator({ creatorType: 'author', selector: 'meta[name="DC.Publisher"]', attribute: 'content', split: '', nameFormat: 'single', rules: [] })];
  spec.tags = newTagConfig({ selector: 'meta[name="DC.Subject"]', attribute: 'content', split: '' });
  spec.attachments = {
    snapshot: false,
    files: [
      newFileAttachment({ selector: 'meta[name="MA.Pdf-url"]', attribute: 'content', kind: 'pdf', title: 'Fulltekst (PDF)' }),
      newFileAttachment({ selector: 'a[href*="/globalassets/"]', urlFilter: '\\.pdf$', kind: 'pdf', titleFrom: 'text', title: 'PDF', all: true }),
    ],
  };
  return spec;
}

const COURTS: [string, string][] = [
  ['hr', 'Norges Høyesterett'],
  ['lb', 'Borgarting lagmannsrett'],
  ['la', 'Agder lagmannsrett'],
  ['lf', 'Frostating lagmannsrett'],
  ['lg', 'Gulating lagmannsrett'],
  ['le', 'Eidsivating lagmannsrett'],
  ['lh', 'Hålogaland lagmannsrett'],
  ['toslo', 'Oslo tingrett'],
];

export function lovdataSpec(): TranslatorSpec {
  const spec = newSpec('https://lovdata.no/', 'Sondre Bogen-Straume');
  spec.meta.translatorID = 'd1e2f3a4-b5c6-4d7e-8f9a-0b1c2d3e4f5a';
  spec.meta.label = 'Lovdata (eksempel)';
  const lov = rule('Lov', 'statute', { kind: 'url', pattern: '/(lov|forskrift)/\\d{4}-\\d{2}-\\d{2}' });
  const dom = rule('Avgjørelse', 'case', { kind: 'url', pattern: '/avgjorelse/[a-z]+-\\d{4}' });
  spec.typeRules = [lov, dom];
  spec.itemType = 'webpage';
  const pageTitle = { kind: 'replace' as const, pattern: '\\s*[-–|]\\s*Lovdata\\s*$', replacement: '' };
  const part = (name: string, source: ValueSource, transforms: Transform[]): TemplatePart => ({ name, source, fallbacks: [], transforms });
  spec.fields = [
    // "Lov 20. mai 2005 nr. 28 om straff (straffeloven)", put together like the hand-written translator
    field(
      'title',
      {
        kind: 'template',
        template: '{type} {dato} [nr. {nr}] {tittel}',
        parts: [
          part('type', { kind: 'url' }, [{ kind: 'regex', pattern: '/(lov|forskrift)/' }, { kind: 'map', name: 'Dokumenttyper', entries: [['lov', 'Lov'], ['forskrift', 'Forskrift']], unmatched: 'keep' }]),
          part('dato', { kind: 'label', label: 'Dato' }, [{ kind: 'regex', pattern: '\\d{4}-\\d{2}-\\d{2}' }, { kind: 'formatDate', locale: 'nb' }]),
          part('nr', { kind: 'label', label: 'Dato' }, [{ kind: 'regex', pattern: '\\d{4}-\\d{2}-\\d{2}-(\\d+)' }]),
          part('tittel', sel('title'), [pageTitle, { kind: 'replace', pattern: '^(Lov|Forskrift)\\s+', replacement: '' }]),
        ],
      },
      [],
      { rules: [lov.id] },
    ),
    field('title', sel('#metaField_publisert'), [], { rules: [dom.id] }),
    // og:title has disappeared from lovdata.no; fall back to <title> without " - Lovdata"
    field('title', og('og:title'), [pageTitle], { fallbacks: [sel('title')] }),
    field('shortTitle', { kind: 'label', label: 'Korttittel' }, [{ kind: 'replace', pattern: '\\s*[–-]\\s*\\w+\\.\\s*$', replacement: '' }], { rules: [lov.id] }),
    field('codeNumber', { kind: 'label', label: 'Dato' }, [], { rules: [lov.id] }),
    field('dateEnacted', { kind: 'label', label: 'Dato' }, [{ kind: 'regex', pattern: '\\d{4}-\\d{2}-\\d{2}' }], { rules: [lov.id] }),
    // The court from the code in the address (/avgjorelse/hr-2021-…)
    field('court', { kind: 'url' }, [{ kind: 'regex', pattern: '/avgjorelse/([a-z]+)-' }, { kind: 'map', name: 'Domstoler', entries: COURTS, unmatched: 'keep' }], { rules: [dom.id] }),
    field('date', sel('#metaField_dato'), [{ kind: 'date' }], { rules: [dom.id] }),
    field('docketNumber', sel('#metaField_publisert'), [], { rules: [dom.id] }),
    field('history', sel('#metaField_saksgang'), [], { rules: [dom.id] }),
    field(
      'abstractNote',
      { kind: 'selector', selector: '.dokument-intro.snl-summary', attribute: '', exclude: 'h2, .snl-lastchanged, .snl-readmore' },
      [{ kind: 'replace', pattern: '[\\s,]+$', replacement: '' }],
      { fallbacks: [{ kind: 'selector', selector: '#metaField_sammendrag', attribute: '', exclude: '.lovhenvisningLabel, .reference, .lovhenvisningSeparator' }] },
    ),
    field('extra', { kind: 'selector', selector: 'p.morTag_mf', attribute: '', all: true, join: '\n' }, [{ kind: 'prefix', value: 'Historie:\n' }], { rules: [lov.id] }),
    field('language', { kind: 'constant', value: 'no' }),
  ];
  spec.creators = [
    newCreator({ creatorType: 'author', from: 'value', value: { kind: 'label', label: 'Departement' }, nameFormat: 'single', rules: [lov.id] }),
    // "Dommerne Wenche Elizabeth Arntzen, Erik Thyness … og Hilde Indreberg."
    newCreator({
      creatorType: 'author',
      selector: '#metaField_rettsmedlemmer',
      split: ',\\s*|\\s+og\\s+',
      transforms: [
        { kind: 'replace', pattern: '^(Dommerne|Dommer|Høyesterettsjustitiarius|Høyesterettsdommer|Lagdommer|Tingrettsdommer|Meddommere?:?)\\s+', replacement: '' },
        { kind: 'replace', pattern: '\\.$', replacement: '' },
      ],
      rules: [dom.id],
    }),
    newCreator({ creatorType: 'counsel', selector: '#metaField_parter', nameFormat: 'single', rules: [dom.id] }),
  ];
  // Keywords are the text before the first link, separated by full stops
  spec.tags = newTagConfig({ from: 'value', value: { kind: 'selector', selector: '#metaField_stikkord', attribute: '', exclude: 'a' }, split: '\\.\\s*' });
  spec.notes = [
    {
      id: uid(),
      title: 'Henvisninger i teksten',
      source: sel('#metaField_henvisning'),
      fallbacks: [],
      transforms: [{ kind: 'replace', pattern: '\\s*\\|\\s*', replacement: '\n' }],
      rules: [dom.id],
    },
  ];
  return spec;
}
