// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  // MV3 everywhere, including Firefox (WXT defaults Firefox to MV2)
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: 'Zotero Translator Generator',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: [
      'storage',
      'activeTab',
      'scripting',
      ...(browser === 'firefox' ? [] : ['sidePanel']),
    ],
    host_permissions: ['<all_urls>'],
    action: {
      default_title: 'Zotero Translator Generator',
    },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'zotero-translator-generator@sstraume97.github.io',
              strict_min_version: '128.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : {}),
  }),
  // JSX (Preact) is configured in tsconfig.json, which Vite's oxc transformer reads
});
