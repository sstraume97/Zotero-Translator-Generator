// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Prints the notes for a GitHub release: the changelog for the version in package.json, in
// English and Norwegian, and how to install the packages.
// Usage: node scripts/release-notes.mjs [tag]    Fails if the tag is not v<version>.

import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const REPO = 'https://github.com/sstraume97/Zotero-Translator-Generator';
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');

const { version, name } = JSON.parse(read('package.json'));
const tag = `v${version}`;
const given = process.argv[2];
if (given && given !== tag) {
  console.error(`The tag is ${given}, but the version in package.json is ${version}. The tag must be ${tag}.`);
  process.exit(1);
}

/** The text under `## [version]`, with relative links made absolute. */
function section(path) {
  const heading = `## [${version}]`;
  const lines = read(path).split('\n');
  const start = lines.findIndex((l) => l.startsWith(heading));
  const length = lines.slice(start + 1).findIndex((l) => l.startsWith('## [') || /^\[[^\]]+\]: /.test(l));
  const text = start === -1 ? '' : lines.slice(start + 1, length === -1 ? undefined : start + 1 + length).join('\n').trim();
  if (!text) {
    console.error(`${path} has no text under “${heading}”.`);
    process.exit(1);
  }
  return text.replace(/\]\((?!https?:|#)([^)]+)\)/g, (_, link) => `](${REPO}/blob/${tag}/${posix.join(posix.dirname(path), link)})`);
}

console.log(`${section('CHANGELOG.md')}

## Installation

| Browser | File |
|---|---|
| Microsoft Edge | \`${name}-${version}-edge.zip\` |
| Google Chrome | \`${name}-${version}-chrome.zip\` |
| Mozilla Firefox | \`${name}-${version}-firefox.zip\` |

See [Installation](${REPO}/blob/${tag}/docs/user-guide.md#1-installation). \`${name}-${version}-sources.zip\` is the source code the packages are built from, and \`SHA256SUMS.txt\` has their checksums.

<details>
<summary>Endringer på norsk</summary>

${section('docs/nb/CHANGELOG.md')}

Se [Installasjon](${REPO}/blob/${tag}/docs/nb/brukerveiledning.md#1-installasjon).

</details>`);
