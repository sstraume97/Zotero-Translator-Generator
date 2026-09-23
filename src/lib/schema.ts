// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Access to the trimmed Zotero schema (src/assets/schema.json, see scripts/update-schema.mjs).

import schemaJson from '../assets/schema.json';

interface ItemTypeDef {
  itemType: string;
  fields: string[];
  baseFields: Record<string, string>;
  creatorTypes: string[];
}

interface LocaleDef {
  itemTypes: Record<string, string>;
  fields: Record<string, string>;
  creatorTypes: Record<string, string>;
}

const schema = schemaJson as unknown as { version: number; itemTypes: ItemTypeDef[]; locales: Record<string, LocaleDef> };

export const schemaVersion = schema.version;

let localeCode = 'en-US';

export function setSchemaLocale(uiLang: string) {
  localeCode = /^(nb|no|nn)\b/i.test(uiLang) ? 'nb-NO' : 'en-US';
}

function locale(): LocaleDef {
  return schema.locales[localeCode] ?? schema.locales['en-US'];
}

export function itemTypes(): { id: string; label: string }[] {
  return schema.itemTypes
    .map((t) => ({ id: t.itemType, label: locale().itemTypes[t.itemType] ?? t.itemType }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function isItemType(id: string): boolean {
  return schema.itemTypes.some((t) => t.itemType === id);
}

function typeDef(itemType: string): ItemTypeDef | undefined {
  return schema.itemTypes.find((t) => t.itemType === itemType);
}

/** Field names valid for the item type, in Zotero's order. */
export function fieldsFor(itemType: string): string[] {
  return typeDef(itemType)?.fields ?? [];
}

export function creatorTypesFor(itemType: string): string[] {
  return typeDef(itemType)?.creatorTypes ?? ['author'];
}

/**
 * Maps a field name to the one valid for `itemType`: `publisher` becomes
 * `institution` for reports, etc. Returns null when the type has no such field.
 */
export function resolveField(itemType: string, field: string): string | null {
  const def = typeDef(itemType);
  if (!def) return null;
  if (def.fields.includes(field)) return field;
  const specific = Object.entries(def.baseFields).find(([, base]) => base === field);
  if (specific) return specific[0];
  const base = def.baseFields[field];
  return base && def.fields.includes(base) ? base : null;
}

export function fieldLabel(field: string): string {
  return locale().fields[field] ?? field;
}

export function itemTypeLabel(itemType: string): string {
  return locale().itemTypes[itemType] ?? itemType;
}

export function creatorTypeLabel(creatorType: string): string {
  return locale().creatorTypes[creatorType] ?? creatorType;
}
