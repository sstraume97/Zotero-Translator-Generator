// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { newSpec, uid, type TranslatorSpec } from '../src/lib/model';

export const PAGE = 'https://www.example.no/rapporter/veileder-om-autisme';
export const LIST = 'https://www.example.no/rapporter';
export const NOW = new Date(Date.UTC(2026, 8, 23, 10, 0, 0));

export function reportSpec(): TranslatorSpec {
  const spec = newSpec(PAGE, 'Test Person');
  spec.meta.translatorID = '00000000-0000-4000-8000-000000000000';
  spec.meta.label = 'Eksempeldirektoratet';
  spec.itemType = 'report';
  spec.detection = { urlPattern: '/rapporter/[^/]+', selector: 'article.publication' };
  spec.fields = [
    { id: uid(), field: 'title', source: { kind: 'selector', selector: 'article h1.publication-title', attribute: '' }, transforms: [] },
    { id: uid(), field: 'abstractNote', source: { kind: 'selector', selector: 'meta[name="description"]', attribute: 'content' }, transforms: [] },
    { id: uid(), field: 'date', source: { kind: 'selector', selector: 'dd.published', attribute: '' }, transforms: [{ kind: 'date' }] },
    { id: uid(), field: 'reportNumber', source: { kind: 'selector', selector: 'dd.report-number', attribute: '' }, transforms: [{ kind: 'regex', pattern: 'IS-\\d+' }] },
    { id: uid(), field: 'ISBN', source: { kind: 'selector', selector: 'dd.isbn', attribute: '' }, transforms: [{ kind: 'isbn' }] },
    { id: uid(), field: 'institution', source: { kind: 'constant', value: "Eksempel's direktorat" }, transforms: [] },
    { id: uid(), field: 'place', source: { kind: 'constant', value: 'Oslo' }, transforms: [] },
  ];
  spec.creators = [
    { id: uid(), creatorType: 'author', selector: 'ul.authors li.author', split: '', nameFormat: 'firstLast' },
    { id: uid(), creatorType: 'editor', selector: 'p.editors span.names', split: ';', nameFormat: 'lastFirst' },
  ];
  spec.tagSelector = 'ul.tags a';
  spec.attachments = { snapshot: true, pdfSelector: 'a.download' };
  spec.multiple = { enabled: true, rowSelector: 'ul.results h3 > a' };
  return spec;
}
