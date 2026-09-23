// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Small approximations of the Zotero.Utilities functions that generated translators
// call. They are only used for the live preview in the side panel; Zotero runs its
// own implementations, so edge cases (odd name formats, exotic dates) may differ.

export function trimInternal(s: string): string {
  return s.replace(/[\xA0\r\n\s]+/g, ' ').trim();
}

export interface Creator {
  firstName?: string;
  lastName: string;
  creatorType: string;
  fieldMode?: 1;
}

export function cleanAuthor(author: string, creatorType: string, useComma = false): Creator {
  author = author
    .replace(/^[\s .,/[\]:]+/, '')
    .replace(/[\s .,/[\]:]+$/, '')
    .replace(/[\s ]+/g, ' ');

  let firstName = '';
  let lastName = author;
  if (useComma) {
    const parts = author.split(/, ?/);
    if (parts.length > 1) [lastName, firstName] = parts;
  } else {
    const space = author.lastIndexOf(' ');
    if (space > 0) {
      firstName = author.slice(0, space);
      lastName = author.slice(space + 1);
    }
  }

  // "JR Smith" -> "J. R."; single letters get a period
  if (/^[A-Z]{2,3}$/.test(firstName) && lastName.toUpperCase() !== lastName) {
    firstName = firstName.split('').join(' ');
  }
  firstName = firstName
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((n) => (/^-?[A-ZЀ-Я]$/.test(n) ? `${n}.` : n))
    .join(' ');

  return { firstName, lastName, creatorType };
}

const MONTHS: Record<string, number> = {};
[
  ['jan', 'januar', 'january'],
  ['feb', 'februar', 'february'],
  ['mar', 'mars', 'march'],
  ['apr', 'april'],
  ['mai', 'may'],
  ['jun', 'juni', 'june'],
  ['jul', 'juli', 'july'],
  ['aug', 'august'],
  ['sep', 'sept', 'september'],
  ['okt', 'oct', 'oktober', 'october'],
  ['nov', 'november'],
  ['des', 'dec', 'desember', 'december'],
].forEach((names, i) => names.forEach((n) => (MONTHS[n] = i + 1)));

const pad = (n: number) => String(n).padStart(2, '0');

/** Returns an ISO date (YYYY, YYYY-MM or YYYY-MM-DD) or false, like ZU.strToISO. */
export function strToISO(str: string): string | false {
  const s = trimInternal(str).toLowerCase();
  let m = s.match(/(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/);
  if (m) return m[3] ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : `${m[1]}-${pad(+m[2])}`;
  m = s.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  m = s.match(/\b(\d{1,2})\.?\s+([a-zæøå]+)\.?,?\s+(\d{4})\b/);
  if (m && MONTHS[m[2]]) return `${m[3]}-${pad(MONTHS[m[2]])}-${pad(+m[1])}`;
  m = s.match(/\b([a-zæøå]+)\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m && MONTHS[m[1]]) return `${m[3]}-${pad(MONTHS[m[1]])}-${pad(+m[2])}`;
  m = s.match(/\b([a-zæøå]+)\.?\s+(\d{4})\b/);
  if (m && MONTHS[m[1]]) return `${m[2]}-${pad(MONTHS[m[1]])}`;
  m = s.match(/\b(1\d{3}|20\d{2})\b/);
  if (m) return m[1];
  return false;
}

export function cleanDOI(s: string): string | false {
  const m = s.match(/10\.\d{4,}\/[^\s"<>]*[^\s"<>.,;]/);
  return m ? m[0] : false;
}

export function cleanISBN(s: string): string | false {
  const m = s.replace(/[‐-―-]/g, '').match(/\b(?:97[89]\d{10}|\d{9}[\dX])\b/i);
  return m ? m[0].toUpperCase() : false;
}

export function cleanISSN(s: string): string | false {
  const m = s.match(/\b(\d{4})[\s‐-―-]?(\d{3}[\dX])\b/i);
  return m ? `${m[1]}-${m[2].toUpperCase()}` : false;
}

/** Like Zotero.Utilities.htmlSpecialChars (without Zotero's internal <ZOTERO…/> tags). */
export function htmlSpecialChars(s: string): string {
  if (!s) return '';
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&apos;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const SMALL_WORDS = /^(a|an|and|as|at|but|by|for|in|nor|of|on|or|the|to|up|via)$/;

export function capitalizeTitle(s: string): string {
  return s
    .split(' ')
    .map((w, i) => (i > 0 && SMALL_WORDS.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}
