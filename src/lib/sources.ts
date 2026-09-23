// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Where existing translators can be opened from: the local Zotero desktop app
// (through its connector server, like the Zotero Connector does) and the
// zotero/translators repository on GitHub.

const ZOTERO = 'http://127.0.0.1:23119';
// Same API version the Zotero Connector sends; Zotero refuses browser requests without it
const HEADERS = { 'Content-Type': 'application/json', 'X-Zotero-Connector-API-Version': '3' };

export interface TranslatorInfo {
  translatorID: string;
  label: string;
  creator?: string;
  target?: string;
  translatorType: number;
  lastUpdated?: string;
  priority?: number;
}

async function zotero(endpoint: string, body: unknown, timeoutMs = 4000): Promise<Response> {
  const res = await fetch(`${ZOTERO}/connector/${endpoint}`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Zotero: HTTP ${res.status}`);
  return res;
}

export async function zoteroAvailable(): Promise<boolean> {
  try {
    await zotero('ping', {}, 1500);
    return true;
  } catch {
    return false;
  }
}

/** Web translators installed in Zotero; only those matching `url` when given. */
export async function zoteroTranslators(url?: string): Promise<TranslatorInfo[]> {
  const res = await zotero('getTranslators', url ? { url } : {}, 15000);
  const list = (await res.json()) as TranslatorInfo[];
  return list.filter((t) => t.translatorType & 4);
}

/**
 * A translator's code from Zotero. Zotero may return it without its JSON header; with
 * `restoreHeader` the header is rebuilt from the metadata, otherwise null is returned.
 */
export async function zoteroTranslatorCode(translator: TranslatorInfo, restoreHeader: false): Promise<string | null>;
export async function zoteroTranslatorCode(translator: TranslatorInfo, restoreHeader?: true): Promise<string>;
export async function zoteroTranslatorCode(translator: TranslatorInfo, restoreHeader = true): Promise<string | null> {
  const res = await zotero('getTranslatorCode', { translatorID: translator.translatorID }, 15000);
  const code = await res.text();
  if (/^\s*{/.test(code)) return code;
  if (!restoreHeader) return null;
  const header = {
    translatorID: translator.translatorID,
    label: translator.label,
    creator: translator.creator ?? '',
    target: translator.target ?? '',
    minVersion: '5.0',
    maxVersion: '',
    priority: translator.priority ?? 100,
    inRepository: true,
    translatorType: translator.translatorType,
    browserSupport: 'gcsibv',
    lastUpdated: translator.lastUpdated ?? '',
  };
  return `${JSON.stringify(header, null, '\t')}\n\n${code}`;
}

/** Translators whose `target` regex matches `url`, from a metadata list. */
export function matchingTranslators(list: TranslatorInfo[], url: string): TranslatorInfo[] {
  return list.filter((t) => {
    if (!t.target) return false;
    try {
      return new RegExp(t.target).test(url);
    } catch {
      return false;
    }
  });
}

const GITHUB_API = 'https://api.github.com/repos/zotero/translators/contents/';
const GITHUB_RAW = 'https://raw.githubusercontent.com/zotero/translators/master/';

/** File names in zotero/translators (one API request; cached by the caller). */
export async function githubTranslatorFiles(): Promise<string[]> {
  const res = await fetch(GITHUB_API, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`);
  const entries = (await res.json()) as { name: string; type: string }[];
  return entries.filter((e) => e.type === 'file' && e.name.endsWith('.js')).map((e) => e.name);
}

export async function githubTranslatorCode(fileName: string): Promise<string> {
  const res = await fetch(GITHUB_RAW + encodeURIComponent(fileName));
  if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`);
  return res.text();
}
