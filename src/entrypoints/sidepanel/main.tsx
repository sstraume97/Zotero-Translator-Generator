// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { render } from 'preact';
import { App } from './App';
import { applyLanguage } from './language';
import { getLanguageChoice } from './store';

getLanguageChoice().then((choice) => {
  applyLanguage(choice);
  render(<App initialLanguage={choice} />, document.getElementById('app')!);
});
