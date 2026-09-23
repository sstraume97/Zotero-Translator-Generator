#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Downloads Zotero's global schema and writes a trimmed copy to src/assets/schema.json.
// Only item types, fields, creator types and the UI locales we ship are kept.
//
// Usage: node scripts/update-schema.mjs [path/to/schema.json]

import { readFile, writeFile } from 'node:fs/promises';

const SCHEMA_URL = 'https://raw.githubusercontent.com/zotero/zotero-schema/master/schema.json';
const LOCALES = ['en-US', 'nb-NO'];
// Types that translators never create
const SKIP_TYPES = new Set(['annotation', 'attachment', 'note']);

const source = process.argv[2];
const schema = source
  ? JSON.parse(await readFile(source, 'utf-8'))
  : await (await fetch(SCHEMA_URL)).json();

const trimmed = {
  version: schema.version,
  itemTypes: schema.itemTypes
    .filter((t) => !SKIP_TYPES.has(t.itemType))
    .map((t) => ({
      itemType: t.itemType,
      fields: t.fields.map((f) => f.field),
      // type-specific field -> base field, e.g. institution -> publisher
      baseFields: Object.fromEntries(t.fields.filter((f) => f.baseField).map((f) => [f.field, f.baseField])),
      creatorTypes: t.creatorTypes.map((c) => c.creatorType),
    })),
  locales: Object.fromEntries(
    LOCALES.map((code) => {
      const l = schema.locales[code];
      return [code, { itemTypes: l.itemTypes, fields: l.fields, creatorTypes: l.creatorTypes }];
    }),
  ),
};

const out = new URL('../src/assets/schema.json', import.meta.url);
await writeFile(out, JSON.stringify(trimmed) + '\n');
console.log(`Wrote schema version ${trimmed.version} (${trimmed.itemTypes.length} item types)`);
