// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

/**
 * Draws the diagrams in the documentation as SVG, in both languages.
 * Usage: node scripts/build-diagrams.mjs, after changing a text or a shape here.
 *
 * The diagrams are narrow and stacked, so that they can be read on a phone without scrolling. They
 * have their own background and follow light and dark mode, both on GitHub and on the website.
 */

import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WIDTH = 480;
const LEFT = 20;
const FULL = WIDTH - 2 * LEFT;
const HALF = (FULL - 20) / 2;
const RIGHT = LEFT + HALF + 20;

const STYLE = `
text { font: 14px system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; fill: #191d22; }
.title { font-size: 16px; font-weight: 700; }
.code { font: 13px ui-monospace, 'Cascadia Code', 'SF Mono', Menlo, Consolas, monospace; }
.muted { fill: #58616b; }
.middle { text-anchor: middle; }
.end { text-anchor: end; }
.back { fill: #f3f5f7; }
.box { fill: #ffffff; stroke: #c3cad1; }
.main { stroke: #1f66b5; stroke-width: 2; }
.rule { stroke: #d9dee3; }
.arrow { fill: none; stroke: #1f66b5; stroke-width: 1.75; stroke-linejoin: round; }
.head { fill: #1f66b5; }
@media (prefers-color-scheme: dark) {
  text { fill: #e6e9ec; }
  .muted { fill: #a0a9b2; }
  .back { fill: #1e2328; }
  .box { fill: #15181c; stroke: #4a535d; }
  .main { stroke: #7db4f2; }
  .rule { stroke: #343b43; }
  .arrow { stroke: #7db4f2; }
  .head { fill: #7db4f2; }
}
`;

const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = (x, y, value, cls = '') => `<text x="${x}" y="${y}"${cls && ` class="${cls}"`}>${esc(value)}</text>`;

/** A box with a heading, the file it is about, and rows of [code, explanation]. */
function box(y, title, file, rows) {
  const height = 62 + (rows.length ? rows.length * 24 + 16 : 0);
  return {
    bottom: y + height,
    svg: [
      `<rect class="box" x="${LEFT}" y="${y}" width="${FULL}" height="${height}" rx="8"/>`,
      text(LEFT + 16, y + 27, title, 'title'),
      text(LEFT + 16, y + 48, file, 'code muted'),
      ...(rows.length ? [`<path class="rule" d="M${LEFT} ${y + 62}h${FULL}"/>`] : []),
      ...rows.flatMap(([code, explanation], i) => {
        const at = y + 86 + i * 24;
        return code ? [text(LEFT + 16, at, code, 'code'), text(LEFT + 176, at, explanation)] : [text(LEFT + 16, at, explanation)];
      }),
    ].join('\n'),
  };
}

/** A small box with one or two centred lines. */
function small(x, y, width, line, second, { code = true, main = false } = {}) {
  const height = second ? 58 : 42;
  const middle = x + width / 2;
  return [
    `<rect class="box${main ? ' main' : ''}" x="${x}" y="${y}" width="${width}" height="${height}" rx="8"/>`,
    text(middle, y + (second ? 25 : 26), line, `${code ? 'code' : 'title'} middle`),
    ...(second ? [text(middle, y + 45, second, 'code muted middle')] : []),
  ].join('\n');
}

const head = (x, y, down) => `<path class="head" d="M${x} ${y}l-5.5 ${down ? -9 : 9}h11z"/>`;
/** A vertical arrow; 'both' has a head at each end. */
function arrow(x, from, to, way = 'down') {
  const up = way !== 'down';
  const down = way !== 'up';
  return [
    `<path class="arrow" d="M${x} ${from + (up ? 7 : 0)}V${to - (down ? 7 : 0)}"/>`,
    ...(down ? [head(x, to, true)] : []),
    ...(up ? [head(x, from, false)] : []),
  ].join('\n');
}

const draw = (height, parts) => `<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright (C) 2026 Sondre Bogen-Straume. Made by scripts/build-diagrams.mjs; do not edit. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}">
<style>${STYLE}</style>
<rect class="back" width="${WIDTH}" height="${height}" rx="10"/>
${parts.join('\n')}
</svg>
`;

/** The parts of the extension and how they talk to each other. */
function architecture(t) {
  const tab = box(LEFT, t('Browser tab', 'Nettleserfane'), t('content.ts (content script)', 'content.ts (innholdsskript)'), [
    ['Picker', t('element picker', 'elementvelger')],
    ['Highlighter', t('marks matches', 'markering av treff')],
    ['evaluate()', t('runs the spec on the page', 'kjører spec mot siden')],
    ['metaTags()', t('meta tags', 'metatagger')],
  ]);
  const panel = box(tab.bottom + 56, t('Side panel', 'Sidepanel'), 'sidepanel/App.tsx (Preact)', [
    ['TranslatorSpec', t('settings', 'innstillinger')],
    ['OpenDialog', t('file, Zotero or GitHub', 'fil, Zotero eller GitHub')],
    ['store.ts', t('projects', 'prosjekter')],
    ['', t('Preview, tests and code', 'Forhåndsvisning, tester og kode')],
  ]);
  const y = panel.bottom + 48;
  const middle = WIDTH / 2;
  return draw(y + 58 + LEFT, [
    tab.svg, panel.svg,
    arrow(middle, tab.bottom + 4, tab.bottom + 52, 'both'),
    text(middle + 16, tab.bottom + 33, t('messages', 'meldinger'), 'muted'),
    arrow(LEFT + HALF / 2, panel.bottom, y - 4),
    arrow(RIGHT + HALF / 2, panel.bottom, y - 4),
    text(RIGHT + HALF / 2 + 16, panel.bottom + 28, 'fetch()', 'code muted'),
    small(LEFT, y, HALF, 'storage.local', t('saved projects', 'lagrede prosjekter')),
    small(RIGHT, y, HALF, 'Zotero / GitHub', 'Zotero: port 23119'),
  ]);
}

/** From an existing file to the settings, and from the settings to a new file and the preview. */
function dataFlow(t) {
  const middle = WIDTH / 2;
  const x = middle - HALF / 2;
  const left = LEFT + HALF / 2;
  const right = RIGHT + HALF / 2;
  const step = 42 + 32;
  const row = (n) => LEFT + n * step;
  const split = row(3) + 58;
  const next = split + 44;
  return draw(next + 2 * step + 42 + LEFT, [
    small(x, row(0), HALF, t('Existing .js file', 'Eksisterende .js-fil'), '', { code: false }),
    arrow(middle, row(0) + 42, row(1) - 4),
    small(x, row(1), HALF, 'translatorFile.ts'),
    arrow(middle, row(1) + 42, row(2) - 4),
    small(x, row(2), HALF, 'importer.ts'),
    arrow(middle, row(2) + 42, row(3) - 4),
    small(x, row(3), HALF, 'TranslatorSpec', 'model.ts', { main: true }),
    `<path class="arrow" d="M${middle} ${split}v18M${left} ${next - 11}V${split + 18}H${right}V${next - 11}"/>`,
    head(left, next - 4, true), head(right, next - 4, true),
    small(LEFT, next, HALF, 'generator.ts'),
    small(RIGHT, next, HALF, 'evaluate.ts'),
    arrow(left, next + 42, next + step - 4),
    arrow(right, next + 42, next + step - 4),
    small(LEFT, next + step, HALF, 'translatorFile.ts'),
    small(RIGHT, next + step, HALF, t('Preview and tests', 'Forhåndsvisning, tester'), '', { code: false }),
    arrow(left, next + step + 42, next + 2 * step - 4),
    small(LEFT, next + 2 * step, HALF, t('New .js file', 'Ny .js-fil'), '', { code: false }),
  ]);
}

/** The preview in Edge and Chrome, where Zotero's own scripts run in a sandbox. */
function engine(t) {
  const middle = WIDTH / 2;
  const page = box(LEFT, t('Browser tab', 'Nettleserfane'), 'content.ts', []);
  const panel = box(page.bottom + 52, t('Side panel', 'Sidepanel'), 'lib/engine.ts', [
    ['run()', t('sends code, address and HTML', 'sender kode, adresse og HTML')],
    ['fetch()', t('fetches for the engine', 'henter for motoren')],
    ['', t('Finds other translators when they are needed', 'Finner andre translatorer ved behov')],
  ]);
  const sandbox = box(panel.bottom + 64, t('Sandbox', 'Sandkasse'), 'engine.html, engine-main.ts', [
    ['Zotero.HTTP', t('asks the panel', 'spør panelet')],
    ['ItemSaver', t('collects the items', 'samler elementene')],
    ['Test, diff', t('from Zotero’s test runner', 'fra Zoteros testkjører')],
    ['', t('Zotero’s scripts, with the translators EM and RDF', 'Zoteros skript, med translatorene EM og RDF')],
  ]);
  return draw(sandbox.bottom + LEFT, [
    page.svg, panel.svg, sandbox.svg,
    arrow(middle, page.bottom, page.bottom + 48),
    text(middle + 16, page.bottom + 30, 'pageHtml', 'code muted'),
    text(middle - 32, panel.bottom + 37, 'postMessage', 'code muted end'),
    arrow(middle - 16, panel.bottom, panel.bottom + 60),
    arrow(middle + 16, panel.bottom + 4, panel.bottom + 64, 'up'),
    text(middle + 32, panel.bottom + 37, 'http, getTranslator', 'code muted'),
  ]);
}

const DIAGRAMS = { architecture, 'data-flow': dataFlow, engine };

/** Every diagram, as [file, SVG]. */
export const diagrams = () => Object.entries(DIAGRAMS).flatMap(([name, make]) => [
  [`docs/diagram-${name}.svg`, make((en) => en)],
  [`docs/nb/diagram-${name}.svg`, make((_, nb) => nb)],
]);

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  for (const [file, svg] of diagrams()) {
    writeFileSync(join(root, file), svg);
    console.log(file);
  }
}
