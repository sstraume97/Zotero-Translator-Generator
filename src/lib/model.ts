// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The translator spec is everything the user configures in the side panel.
// It is serialized to storage and turned into translator code by generator.ts.

/** Where a value comes from on the page. */
export type ValueSource =
  | {
      kind: 'selector';
      selector: string;
      /** '' = text content; `href`/`src` are resolved to absolute URLs */
      attribute: string;
      /** Read every match and join them with `join` instead of using the first match. */
      all?: boolean;
      join?: string;
      /** Text only: descendants matching this selector are removed before reading (e.g. headings, "read more" links). */
      exclude?: string;
    }
  /** The value next to a label in a fact box, e.g. `<dt>Dato</dt><dd>…</dd>` or `<strong>Dato:</strong> …` */
  | { kind: 'label'; label: string }
  | { kind: 'constant'; value: string }
  | { kind: 'url' }
  /**
   * Several values put together, e.g. `Lov {dato} [nr. {nr}] {tittel}`. `{name}` is the
   * value of the part with that name; text in `[…]` is left out when a part in it is empty.
   */
  | { kind: 'template'; template: string; parts: TemplatePart[] }
  /** A value from JSON-LD (schema.org) on the page, e.g. `headline` or `author.name`; several values are joined with `; `. */
  | { kind: 'jsonld'; path: string };

/** A source with its fallbacks and clean-up: the value of a field, a template part or a note. */
export interface ValueChain {
  source: ValueSource;
  /** Tried in order when the source gives an empty value. */
  fallbacks: ValueSource[];
  transforms: Transform[];
}

export interface TemplatePart extends ValueChain {
  /** Used as `{name}` in the template; letters, digits and _ (a JavaScript identifier). */
  name: string;
}

export type Transform =
  | { kind: 'regex'; pattern: string } // keep first capture group (or whole match)
  | { kind: 'replace'; pattern: string; replacement: string }
  | { kind: 'date' } // ZU.strToISO
  | { kind: 'doi' } // ZU.cleanDOI
  | { kind: 'isbn' } // ZU.cleanISBN
  | { kind: 'issn' } // ZU.cleanISSN
  | { kind: 'titleCase' } // ZU.capitalizeTitle(x, true)
  | { kind: 'prefix'; value: string }
  | { kind: 'suffix'; value: string }
  /**
   * Looks the value up in a table (`hr` → `Norges Høyesterett`). `name` becomes the name of the
   * table in the code (UPPER_CASE); values not in the table are kept or give an empty value.
   */
  | { kind: 'map'; name: string; entries: [string, string][]; unmatched: 'keep' | 'empty' }
  /** A date written out: `2005-05-20` → `20. mai 2005` (nb) or `May 20, 2005` (en). */
  | { kind: 'formatDate'; locale: 'nb' | 'en' };

/** Only set a field when a value on the page matches (or does not match) a pattern, case-insensitively. */
export interface FieldCondition {
  source: ValueSource;
  pattern: string;
  negate: boolean;
}

export interface FieldMapping extends ValueChain {
  id: string;
  field: string;
  /** Type rule ids this mapping applies to; empty = all. */
  rules: string[];
  condition?: FieldCondition;
}

export type NameFormat = 'firstLast' | 'lastFirst' | 'single';

/** Where names or tags come from: every element a selector matches, or one value (label, meta tag, template …). */
export type ListFrom = 'elements' | 'value';

export interface CreatorMapping {
  id: string;
  creatorType: string;
  from: ListFrom;
  /** from = 'elements' */
  selector: string;
  /** '' = text content, otherwise an attribute such as `content` (meta tags). */
  attribute: string;
  /** from = 'value' */
  value: ValueSource;
  /** When set, each value is split on this regex source (e.g. `,|\band\b`). */
  split: string;
  /** Applied to each name after splitting, e.g. removing a title such as «Dommer». */
  transforms: Transform[];
  nameFormat: NameFormat;
  rules: string[];
}

/** How a type rule recognises its pages. */
export type RuleCondition =
  | { kind: 'url'; pattern: string }
  | { kind: 'exists'; selector: string }
  /** A value on the page (e.g. the `DC.Type` meta tag) matches `pattern`, case-insensitively. */
  | { kind: 'value'; source: ValueSource; pattern: string };

/** One kind of document on the site ("NOU", "Rundskriv" …) and its Zotero item type. */
export interface TypeRule {
  id: string;
  name: string;
  itemType: string;
  condition: RuleCondition;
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

export type FileKind = 'pdf' | 'word' | 'excel' | 'powerpoint' | 'epub' | 'html' | 'other' | 'link';

export interface FileAttachment {
  id: string;
  /** Elements holding the file address (usually links). */
  selector: string;
  /** '' = `href` (or `src`); another attribute such as `content` is resolved against the page URL. */
  attribute: string;
  /** Every match, or only the first one. */
  all: boolean;
  /** Only addresses matching this regex (case-insensitive); empty = all. */
  urlFilter: string;
  kind: FileKind;
  /** Title from the link text (with `title` as fallback), or always `title`. */
  titleFrom: 'text' | 'fixed';
  /** Empty = the default title for the kind. */
  title: string;
  rules: string[];
}

export interface Attachments {
  snapshot: boolean;
  files: FileAttachment[];
}

export interface TagConfig {
  from: ListFrom;
  selector: string;
  /** '' = text content */
  attribute: string;
  value: ValueSource;
  /** Split each value on this regex, e.g. `,` for "A, B, C"; empty = no split. */
  split: string;
  /** Applied to each tag after splitting. */
  transforms: Transform[];
}

/** A note on the item, e.g. the references in a court decision. */
export interface NoteMapping extends ValueChain {
  id: string;
  /** Heading of the note (`<h2>`); empty = none. */
  title: string;
  rules: string[];
}

export interface TranslatorSpec {
  version: 3;
  meta: TranslatorMeta;
  /** The item type, or the default type when type rules are used. */
  itemType: string;
  /** Rules that choose the item type per page, first match wins. Empty = always `itemType`. */
  typeRules: TypeRule[];
  /** With type rules: pages matching no rule get `itemType` ('default') or are not detected ('none'). */
  ruleFallback: 'default' | 'none';
  /** Run Embedded Metadata first and only override the mapped fields. */
  useEM: boolean;
  detection: Detection;
  fields: FieldMapping[];
  creators: CreatorMapping[];
  tags: TagConfig;
  notes: NoteMapping[];
  attachments: Attachments;
  multiple: MultipleConfig;
  /** Example pages used for generated test cases. */
  testUrls: string[];
}

/** MIME types, default titles and file extensions per file kind. */
export const FILE_KINDS: Record<FileKind, { mimeType: string; title: string; extensions: string }> = {
  pdf: { mimeType: 'application/pdf', title: 'Full Text PDF', extensions: 'pdf' },
  word: { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', title: 'Word Document', extensions: 'docx?' },
  excel: { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', title: 'Spreadsheet', extensions: 'xlsx?' },
  powerpoint: { mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', title: 'Presentation', extensions: 'pptx?' },
  epub: { mimeType: 'application/epub+zip', title: 'EPUB', extensions: 'epub' },
  html: { mimeType: 'text/html', title: 'Full Text HTML', extensions: 'html?' },
  other: { mimeType: '', title: 'Attachment', extensions: '' },
  link: { mimeType: 'text/html', title: 'Link', extensions: '' },
};

/** Key of the default variant (no rule matched). */
export const DEFAULT_VARIANT = 'default';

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
    version: 3,
    meta: {
      translatorID: uuid(),
      label: pageUrl ? labelFromUrl(pageUrl) : 'New Translator',
      creator,
      target: targetFromUrl(pageUrl),
      priority: 100,
    },
    itemType: 'webpage',
    typeRules: [],
    ruleFallback: 'default',
    useEM: false,
    detection: { urlPattern: '', selector: '' },
    fields: [],
    creators: [],
    tags: newTagConfig(),
    notes: [],
    attachments: { snapshot: true, files: [] },
    multiple: { enabled: false, rowSelector: '' },
    testUrls: pageUrl ? [pageUrl] : [],
  };
}

export const emptySelector = (): ValueSource => ({ kind: 'selector', selector: '', attribute: '' });

export function newTagConfig(partial: Partial<TagConfig> = {}): TagConfig {
  return { from: 'elements', selector: '', attribute: '', value: emptySelector(), split: '', transforms: [], ...partial };
}

export function newCreator(partial: Partial<CreatorMapping> = {}): CreatorMapping {
  return {
    id: uid(),
    creatorType: 'author',
    from: 'elements',
    selector: '',
    attribute: '',
    value: emptySelector(),
    split: '',
    transforms: [],
    nameFormat: 'firstLast',
    rules: [],
    ...partial,
  };
}

/** Table names in code: `Domstoler` → `DOMSTOLER`. */
export function tableName(name: string): string {
  const n = name
    .toUpperCase()
    .replace(/Æ/g, 'AE')
    .replace(/[ØÖ]/g, 'O')
    .replace(/[ÅÄ]/g, 'A')
    .normalize('NFKD')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return !n ? 'TABLE' : /^\d/.test(n) ? `T_${n}` : n;
}

/** Template part names: `{år}` → `ar`; must be JavaScript identifiers. */
export function partName(name: string): string {
  const n = name
    .replace(/æ/gi, 'ae')
    .replace(/[øö]/gi, 'o')
    .replace(/[åä]/gi, 'a')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9_]+/g, '');
  return !n ? 'part' : /^\d/.test(n) ? `p${n}` : n;
}

/** Names used as `{name}` in a template, in order, without duplicates. */
export function templateNames(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))];
}

export function newFileAttachment(partial: Partial<FileAttachment> = {}): FileAttachment {
  return {
    id: uid(),
    selector: '',
    attribute: '',
    all: false,
    urlFilter: '',
    kind: 'pdf',
    titleFrom: 'fixed',
    title: '',
    rules: [],
    ...partial,
  };
}

/**
 * Brings a spec from any earlier format (stored projects, embedded blocks in
 * translator files) up to the current one. Idempotent.
 */
export function migrateSpec(input: any): TranslatorSpec {
  const spec = structuredClone(input ?? {});
  const base = newSpec();
  spec.meta = { ...base.meta, ...(spec.meta ?? {}) };
  spec.itemType ??= base.itemType;
  spec.typeRules ??= [];
  spec.ruleFallback ??= 'default';
  spec.useEM ??= false;
  spec.detection = { ...base.detection, ...(spec.detection ?? {}) };
  spec.fields = (spec.fields ?? []).map((f: any) => ({ fallbacks: [], rules: [], transforms: [], ...f }));
  // v2 → v3: creators and tags can come from one value, and have transforms
  spec.creators = (spec.creators ?? []).map((c: any) => newCreator(c));
  // v1: tagSelector → tags
  spec.tags = newTagConfig(spec.tags ?? { selector: spec.tagSelector ?? '' });
  delete spec.tagSelector;
  spec.notes = (spec.notes ?? []).map((n: any) => ({ title: '', fallbacks: [], transforms: [], rules: [], ...n }));
  // v1: attachments.pdfSelector → one PDF file row
  const att = spec.attachments ?? {};
  const files: FileAttachment[] = (att.files ?? []).map((f: any) => newFileAttachment(f));
  if (att.pdfSelector) files.unshift(newFileAttachment({ selector: att.pdfSelector }));
  spec.attachments = { snapshot: att.snapshot ?? true, files };
  spec.multiple = { ...base.multiple, ...(spec.multiple ?? {}) };
  spec.testUrls ??= [];
  spec.version = 3;
  return spec as TranslatorSpec;
}

/** Stable, readable keys for rules in generated code (`nou`, `rundskriv` …); the default is `default`. */
export function variantKeys(rules: TypeRule[]): Map<string, string> {
  const keys = new Map<string, string>();
  const used = new Set([DEFAULT_VARIANT]);
  for (const r of rules) {
    let key =
      r.name
        .toLowerCase()
        .replace(/æ/g, 'ae')
        .replace(/[øö]/g, 'o')
        .replace(/[åä]/g, 'a')
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'type';
    if (/^\d/.test(key)) key = `t_${key}`;
    let unique = key;
    for (let i = 2; used.has(unique); i++) unique = `${key}_${i}`;
    used.add(unique);
    keys.set(r.id, unique);
  }
  return keys;
}
