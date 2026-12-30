// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { resolveLanguage, setLanguage, type LanguageChoice } from '@/lib/i18n';
import { setSchemaLocale } from '@/lib/schema';

/** Sets the language of the panel, and of the names from Zotero's schema. */
export function applyLanguage(choice: LanguageChoice) {
  const browserLanguage = browser.i18n.getUILanguage();
  const language = resolveLanguage(choice, browserLanguage);
  setLanguage(language);
  setSchemaLocale(language);
  // Also decides how dates are written; keeps e.g. en-GB when the browser's language is used
  document.documentElement.lang = resolveLanguage('auto', browserLanguage) === language ? browserLanguage : language;
}
