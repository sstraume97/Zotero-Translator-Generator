// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { render } from 'preact';
import { setLanguage } from '@/lib/i18n';
import { setSchemaLocale } from '@/lib/schema';
import { App } from './App';

const lang = browser.i18n.getUILanguage();
setLanguage(lang);
setSchemaLocale(lang);
document.documentElement.lang = lang;

render(<App />, document.getElementById('app')!);
