// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The translator spec is everything the user configures in the side panel.
// It is serialized to storage and turned into translator code by generator.ts.

/** Where a value comes from on the page. */
export type ValueSource =
  | { kind: 'selector'; selector: string; attribute: string } // attribute '' = text content
  | { kind: 'constant'; value: string }
  | { kind: 'url' };

export type Transform =
  | { kind: 'regex'; pattern: string } // keep first capture group (or whole match)
  | { kind: 'replace'; pattern: string; replacement: string }
  | { kind: 'date' } // ZU.strToISO
  | { kind: 'doi' } // ZU.cleanDOI
  | { kind: 'isbn' } // ZU.cleanISBN
  | { kind: 'issn' } // ZU.cleanISSN
  | { kind: 'titleCase' } // ZU.capitalizeTitle(x, true)
  | { kind: 'prefix'; value: string }
  | { kind: 'suffix'; value: string };

export interface FieldMapping {
  id: string;
  field: string;
  source: ValueSource;
  transforms: Transform[];
}

export type NameFormat = 'firstLast' | 'lastFirst' | 'single';

export interface CreatorMapping {
  id: string;
  creatorType: string;
  selector: string;
  /** When set, the text of each match is split on this regex source (e.g. `,|\band\b`). */
  split: string;
  nameFormat: NameFormat;
}

export interface TranslatorMeta {
  translatorID: string;
  label: string;
  creator: string;
  target: string;
  priority: number;
}

export interface Detection {
  /** Regex source that the URL must match to be a single item page. Empty = any URL matching target. */
  urlPattern: string;
  /** CSS selector that must exist on a single item page. Empty = no check. */
  selector: string;
}

export interface MultipleConfig {
  enabled: boolean;
  /** Selector for the result links (<a> elements) on list/search pages. */
  rowSelector: string;
}

export interface Attachments {
  snapshot: boolean;
  /** Selector for a PDF link; empty = no PDF. */
  pdfSelector: string;
}

export interface TranslatorSpec {
  version: 1;
  meta: TranslatorMeta;
  itemType: string;
  /** Run Embedded Metadata first and only override the mapped fields. */
  useEM: boolean;
  detection: Detection;
  fields: FieldMapping[];
  creators: CreatorMapping[];
  tagSelector: string;
  attachments: Attachments;
  multiple: MultipleConfig;
  /** Example pages used for generated test cases. */
  testUrls: string[];
}

export const EM_TRANSLATOR_ID = '951c027d-74ac-47d4-a107-9c3069ab7b48';

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function uuid(): string {
  return crypto.randomUUID();
}

/** `^https?://(www\.)?example\.org/` for a page URL. */
export function targetFromUrl(pageUrl: string): string {
  try {
    const { hostname, port } = new URL(pageUrl);
    const host = hostname.replace(/^www\./, '') + (port ? `:${port}` : '');
    return `^https?://(www\\.)?${escapeRegex(host)}/`;
  } catch {
    return '';
  }
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function labelFromUrl(pageUrl: string): string {
  try {
    return new URL(pageUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'New Translator';
  }
}

export function newSpec(pageUrl = '', creator = ''): TranslatorSpec {
  return {
    version: 1,
    meta: {
      translatorID: uuid(),
      label: pageUrl ? labelFromUrl(pageUrl) : 'New Translator',
      creator,
      target: targetFromUrl(pageUrl),
      priority: 100,
    },
    itemType: 'webpage',
    useEM: false,
    detection: { urlPattern: '', selector: '' },
    fields: [],
    creators: [],
    tagSelector: '',
    attachments: { snapshot: true, pdfSelector: '' },
    multiple: { enabled: false, rowSelector: '' },
    testUrls: pageUrl ? [pageUrl] : [],
  };
}
