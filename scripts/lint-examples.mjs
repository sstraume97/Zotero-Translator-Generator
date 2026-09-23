#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Lints the example translators with zotero/translators' own ESLint setup, the check
// a translator must pass to be accepted there. The files are copied into a checkout
// of zotero/translators (where the ESLint plugin reads them as translators), linted,
// and removed again.
//
// Usage: node scripts/lint-examples.mjs <path to zotero/translators with npm ci done>

import { execFileSync } from 'node:child_process';
import { copyFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const checkout = process.argv[2];
if (!checkout) {
  console.error('Usage: node scripts/lint-examples.mjs <path to zotero/translators>');
  process.exit(2);
}

const examples = new URL('../examples/', import.meta.url);
const files = (await readdir(examples)).filter((f) => f.endsWith('.js'));
for (const f of files) await copyFile(new URL(f, examples), join(checkout, f));
let failed = false;
try {
  // ESLint's own entry point, without a shell: the file names contain spaces
  execFileSync(process.execPath, [join('node_modules', 'eslint', 'bin', 'eslint.js'), ...files], { cwd: checkout, stdio: 'inherit' });
  console.log(`${files.length} examples pass zotero/translators' ESLint checks`);
} catch {
  failed = true;
} finally {
  for (const f of files) await rm(join(checkout, f), { force: true });
}
process.exit(failed ? 1 : 0);
