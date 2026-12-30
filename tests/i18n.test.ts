// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { readFileSync } from 'node:fs';
import { afterEach, expect, test } from 'vitest';
import { resolveLanguage, setLanguage, strings, t } from '../src/lib/i18n';
import { itemTypeLabel, setSchemaLocale } from '../src/lib/schema';

/** Every text, by its path. The editor's own phrases are only given where they differ from English. */
function texts(value: unknown, path = ''): Map<string, unknown> {
  if (path === 'editorPhrases' || !value || typeof value !== 'object') return new Map([[path, value]]);
  return new Map(Object.entries(value).flatMap(([k, v]) => [...texts(v, path ? `${path}.${k}` : k)]));
}

afterEach(() => {
  setLanguage('en');
  setSchemaLocale('en');
});

test('follows the browser unless a language is chosen', () => {
  for (const l of ['nb', 'nb-NO', 'nn-NO', 'no']) expect(resolveLanguage('auto', l)).toBe('nb');
  for (const l of ['en', 'en-GB', 'nl', 'sv-SE', 'de']) expect(resolveLanguage('auto', l)).toBe('en');
  expect(resolveLanguage('en', 'nb-NO')).toBe('en');
  expect(resolveLanguage('nb', 'en-US')).toBe('nb');
});

test('switches the panel and the names from Zotero’s schema', () => {
  expect([t.secFields, itemTypeLabel('book')]).toEqual(['Fields', 'Book']);
  setLanguage('nb');
  setSchemaLocale('nb');
  expect([t.secFields, itemTypeLabel('book')]).toEqual(['Felt', 'Bok']);
});

test('has the same texts in both languages', () => {
  const [en, nb] = [texts(strings.en), texts(strings.nb)];
  expect([...nb.keys()].sort()).toEqual([...en.keys()].sort());
  for (const [key, value] of en) expect(typeof nb.get(key), key).toBe(typeof value);
});

test('has no Norwegian letters in the English texts', () => {
  for (const [key, value] of texts(strings.en)) expect(String(value), key).not.toMatch(/[æøåÆØÅ]/);
});

test('has the same manifest texts in both languages', () => {
  const read = (l: string) => Object.keys(JSON.parse(readFileSync(`public/_locales/${l}/messages.json`, 'utf8')));
  expect(read('nb')).toEqual(read('en'));
});
