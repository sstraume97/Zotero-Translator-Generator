// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { newCreator, newFileAttachment, newSpec, newTagConfig, uid, type FieldMapping, type Transform, type TranslatorSpec, type ValueSource } from '../src/lib/model';

export const PAGE = 'https://www.example.no/rapporter/veileder-om-autisme';
export const LIST = 'https://www.example.no/rapporter';
export const NOW = new Date(Date.UTC(2026, 8, 23, 10, 0, 0));

export const sel = (selector: string, attribute = ''): ValueSource => ({ kind: 'selector', selector, attribute });

export function field(name: string, source: ValueSource, transforms: Transform[] = [], extra: Partial<FieldMapping> = {}): FieldMapping {
  return { id: uid(), field: name, source, fallbacks: [], transforms, rules: [], ...extra };
}

export function reportSpec(): TranslatorSpec {
  const spec = newSpec(PAGE, 'Test Person');
  spec.meta.translatorID = '00000000-0000-4000-8000-000000000000';
  spec.meta.label = 'Eksempeldirektoratet';
  spec.itemType = 'report';
  spec.detection = { urlPattern: '/rapporter/[^/]+', selector: 'article.publication' };
  spec.fields = [
    field('title', sel('article h1.publication-title')),
    field('abstractNote', sel('meta[name="description"]', 'content')),
    field('date', sel('dd.published'), [{ kind: 'date' }]),
    field('reportNumber', sel('dd.report-number'), [{ kind: 'regex', pattern: 'IS-\\d+' }]),
    field('ISBN', sel('dd.isbn'), [{ kind: 'isbn' }]),
    field('institution', { kind: 'constant', value: "Eksempel's direktorat" }),
    field('place', { kind: 'constant', value: 'Oslo' }),
  ];
  spec.creators = [
    newCreator({ creatorType: 'author', selector: 'ul.authors li.author', attribute: '', split: '', nameFormat: 'firstLast', rules: [] }),
    newCreator({ creatorType: 'editor', selector: 'p.editors span.names', attribute: '', split: ';', nameFormat: 'lastFirst', rules: [] }),
  ];
  spec.tags = newTagConfig({ selector: 'ul.tags a', attribute: '', split: '' });
  spec.attachments = { snapshot: true, files: [newFileAttachment({ selector: 'a.download' })] };
  spec.multiple = { enabled: true, rowSelector: 'ul.results h3 > a' };
  return spec;
}
