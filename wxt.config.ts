// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'wxt';

/** The licences of the npm packages bundled into the extension, which must follow every copy of it. */
function thirdPartyLicenses(): string {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as {
    packages: Record<string, { version: string; license?: string; dev?: boolean; optional?: boolean; devOptional?: boolean }>;
  };
  const parts = Object.entries(lock.packages)
    .filter(([path, p]) => path && !p.dev && !p.optional && !p.devOptional && existsSync(path))
    .map(([path, p]) => {
      const file = readdirSync(path).find((f) => /^licen[cs]e/i.test(f));
      if (!file) throw new Error(`No licence file in ${path}`);
      return `${path.replace(/^.*node_modules\//, '')} ${p.version} (${p.license})\n\n${readFileSync(`${path}/${file}`, 'utf8').trim()}\n`;
    });
  return `Zotero Translator Generator includes these packages:\n\n${parts.join(`\n${'-'.repeat(72)}\n\n`)}`;
}

// See https://wxt.dev/api/config.html
export default defineConfig({
  // The website is not part of the extension's source package
  zip: { excludeSources: ['_site/**'] },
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
    // The engine page runs translators with Zotero's own code, which evaluates them;
    // only sandbox pages may do that in MV3. Firefox has no sandbox pages, so the
    // panel falls back to its own approximate preview there.
    ...(browser === 'firefox' ? {} : { sandbox: { pages: ['engine.html'] } }),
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
  hooks: {
    // Firefox cannot run the engine page (no sandbox pages), so its files are left out
    'build:publicAssets': (wxt, files) => {
      files.push(
        { absoluteSrc: `${wxt.config.root}/LICENSE`, relativeDest: 'LICENSE.txt' },
        { contents: thirdPartyLicenses(), relativeDest: 'THIRD-PARTY-LICENSES.txt' },
      );
      if (wxt.config.browser !== 'firefox') return;
      const keep = files.filter((f) => !/^engine(\.html$|[/\\])/.test(f.relativeDest));
      files.splice(0, files.length, ...keep);
    },
  },
  // JSX (Preact) is configured in tsconfig.json, which Vite's oxc transformer reads
});
