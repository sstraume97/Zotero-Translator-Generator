// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

/**
 * Builds the website (GitHub Pages) from the Markdown files in the repository and the texts in
 * site/content.mjs. Usage: node scripts/build-site.mjs [folder], by default _site.
 */

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { flowchart } from '@mermaid-js/diagram-flowchart';
import mermaid from '@mermaid-js/mermaid-base';
import hljs from 'highlight.js/lib/common';
import { Marked } from 'marked';
import { DEMO_CODE, DOCS, HOME, PAGES, TEXT } from '../site/content.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'https://github.com/sstraume97/Zotero-Translator-Generator';
const SITE = 'https://sstraume97.github.io/Zotero-Translator-Generator/';
const LANGS = ['en', 'nb'];

const read = (path) => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Every page made from Markdown, by language and file. `out` is its folder on the website. */
const pages = LANGS.flatMap((lang) => PAGES[lang].flatMap(([, list]) => list).map(([name, file, title], index) => (
  { lang, file, title, index, out: posix.join(DOCS[lang], name, '/') })));
const pageOf = (lang, file) => pages.find((p) => p.file === file && p.lang === lang) ?? pages.find((p) => p.file === file);

/** The address of one folder or file on the website, seen from a page. */
const from = (out, target) => posix.relative(`/${out}`, `/${target}`).replace(/^$/, '.') + (target === '' || target.endsWith('/') ? '/' : '');

/** The anchor GitHub gives a heading, so that links work in both places. */
function slugger() {
  const used = new Map();
  return (text) => {
    const slug = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
    const n = used.get(slug) ?? 0;
    used.set(slug, n + 1);
    return n ? `${slug}-${n}` : slug;
  };
}

/** The text of a file without the parts the website shows in its own way. */
function source(page) {
  let text = read(page.file)
    .replace(/^(\*\*English\*\* · \[Norsk\]|\[English\]\(.*\) · \*\*Norsk\*\*).*\n+/m, '')
    .replace(/^## (Contents|Innhold)\n[\s\S]*?\n---\n/m, '');
  // The security policy has both languages in one file
  if (page.file === 'SECURITY.md') {
    const at = text.indexOf('\n## Sikkerhet\n');
    text = page.lang === 'nb' ? text.slice(at + 1).replace(/^## /, '# ') : text.slice(0, at);
  }
  return text;
}

/** Where a link in a Markdown file goes on the website; what is not on the website goes to GitHub. */
function href(page, link) {
  if (/^[a-z]+:/i.test(link) || link.startsWith('#')) return link;
  const [path, anchor] = link.split('#');
  const file = posix.join(posix.dirname(page.file), decodeURIComponent(path));
  const target = pageOf(page.lang, file);
  const hash = anchor ? `#${anchor}` : '';
  if (target) return from(page.out, target.out) + hash;
  if (file.endsWith('.png')) return from(page.out, `img/${imageName(file)}`);
  if (!existsSync(join(root, file))) throw new Error(`${page.file} links to ${link}, which does not exist`);
  return `${REPO}/${statSync(join(root, file)).isDirectory() ? 'tree' : 'blob'}/main/${encodeURI(file.replace(/\/$/, ''))}${hash}`;
}

const imageName = (file) => `${file.includes('/nb/') ? 'nb' : 'en'}-${posix.basename(file)}`;
const images = LANGS.flatMap((lang) => ['panel', 'rules', 'files', 'import', 'code'].map((n) => `docs/${lang === 'nb' ? 'nb/' : ''}screenshot-${n}.png`));

/** A PNG's size in CSS pixels; the screenshots are taken at double size. */
function imageSize(file) {
  const png = readFileSync(join(root, file));
  return { width: png.readUInt32BE(16) / 2, height: png.readUInt32BE(20) / 2 };
}

function picture(page, file, alt) {
  const t = TEXT[page.lang];
  const { width, height } = imageSize(file);
  const url = from(page.out, `img/${imageName(file)}`);
  return `<figure class="shot"><a href="${url}" title="${t.fullImage}"><img src="${url}" alt="${esc(alt)}" width="${width}" height="${height}" loading="lazy"></a></figure>\n`;
}

const highlight = (code, lang) => (lang && hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang }).value : esc(code));

await mermaid.registerPlugins([flowchart]);
mermaid.initialize({
  deterministic: true,
  // The widths of the letters, with some more room between the lines than the font asks for
  fontTables: [{ ...JSON.parse(read('site/fonts/schibsted-grotesk.json')), lineGap: 220 }],
  fontFamily: 'Schibsted Grotesk',
  flowchart: { wrappingWidth: 300, padding: 16, diagramPadding: 1 },
});
await mermaid.preload({ diagrams: ['flowchart'] });

/** A Mermaid diagram as SVG. The colours are in style.css, and the page does not allow inline styles. */
function diagram(page, code, id) {
  const { svg, width, height, warnings } = mermaid.renderSync(code, { id });
  if (warnings.length) throw new Error(`${page.file}: ${warnings.map((w) => w.message).join(', ')}`);
  return `<figure class="diagram">${svg.replace(/<svg [^>]*>/, (tag) => tag
    .replace(/ (style|font-family|font-size|width)="[^"]*"/g, '')
    .replace('<svg', `<svg width="${Math.ceil(width)}" height="${Math.ceil(height)}"`))}</figure>\n`;
}

/** Markdown → HTML, with the headings and the text of each section for the search. */
function render(page, markdown) {
  const slug = slugger();
  const headings = [];
  let drawn = 0;
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const text = plain(html);
        const id = slug(text);
        headings.push({ depth, id, text });
        if (depth === 1) return `<h1 id="${id}">${html}</h1>\n`;
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}">${/<a /.test(html) ? esc(text) : html}</a></h${depth}>\n`;
      },
      link({ href: to, title, tokens }) {
        return `<a href="${esc(href(page, to))}"${title ? ` title="${esc(title)}"` : ''}>${this.parser.parseInline(tokens)}</a>`;
      },
      code({ text, lang }) {
        if (lang === 'mermaid') return diagram(page, text, `diagram-${++drawn}`);
        return `<pre tabindex="0"><code>${highlight(text, lang)}</code></pre>\n`;
      },
      table(token) {
        const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')}</tr>`;
        return `<div class="table" tabindex="0"><table><thead>${row(token.header, 'th')}</thead><tbody>${token.rows.map((r) => row(r, 'td')).join('')}</tbody></table></div>\n`;
      },
      html({ text }) {
        const [, src, alt] = /^<img src="([^"]+)" alt="([^"]*)"/.exec(text) ?? [];
        if (!src) throw new Error(`${page.file} has HTML the website does not know: ${text}`);
        return picture(page, posix.join(posix.dirname(page.file), src), alt);
      },
    },
  });
  const html = marked.parse(markdown);
  return { html, headings };
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'" };
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39|#x27);/g, (e) => ENTITIES[e]);

/** One entry per section for the search. */
function sections(page, html, headings) {
  const parts = html.split(/(?=<h[1-6] id=")/).filter((p) => /^<h/.test(p));
  return parts.map((part, i) => ({
    p: page.title,
    h: i ? headings[i].text : '',
    u: page.out + (i ? `#${headings[i].id}` : ''),
    x: plain(part.replace(/^<h[\s\S]*?<\/h\d>/, '').replace(/<\/(p|li|td|th|pre|h\d|title|desc|text|tspan)>/g, ' $&')).replace(/\s+/g, ' ').trim(),
  }));
}

const icons = {
  search: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 5 5"/></svg>',
};

/** A file with its version in the address, so that a new page is never shown with an old file from the browser's cache. */
const versioned = (name) => `${name}?v=${createHash('sha256').update(read(`site/${name}`)).digest('hex').slice(0, 10)}`;
const STYLE = versioned('style.css');
const SCRIPT = versioned('site.js');

/** The frame around every page. */
function layout({ lang, out, other, title, description, body, home = false, absolute = '' }) {
  const t = TEXT[lang];
  const to = (target) => (absolute ? absolute + target : from(out, target));
  const front = lang === 'nb' ? 'nb/' : '';
  const name = 'Zotero Translator Generator';
  const second = lang === 'en' ? 'nb' : 'en';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<title>${esc(title === name ? title : `${title} – ${name}`)}</title>
<meta name="description" content="${esc(description)}">
<meta name="color-scheme" content="light dark">
${absolute ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${out}">
<link rel="alternate" hreflang="${lang}" href="${SITE}${out}">
<link rel="alternate" hreflang="${second}" href="${SITE}${other}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${out}">
<meta property="og:image" content="${SITE}img/social-${lang}.png">
<meta name="twitter:card" content="summary_large_image">`}
<link rel="icon" href="${to('img/icon-32.png')}">
<link rel="preload" href="${to('fonts/schibsted-grotesk-latin-wght-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${to(STYLE)}">
<script src="${to(SCRIPT)}" defer></script>
</head>
<body${home ? ' class="home"' : ''} data-root="${to('')}" data-lang="${lang}">
<a class="skip" href="#content">${t.skip}</a>
<header class="top">
<a class="brand" href="${to(front)}"><img src="${to('img/icon-96.png')}" alt="" width="28" height="28"><span>${name}</span></a>
<nav aria-label="${t.menu}">
<a href="${to(`${DOCS[lang]}/`)}">${t.docs}</a>
<a href="${to(front)}#install">${t.install}</a>
<a href="${REPO}">GitHub</a>
<a href="${to(other)}" lang="${second}" hreflang="${second}">${t.otherLanguage}</a>
<button type="button" class="search-open" aria-label="${t.search}" hidden>${icons.search}<span>${t.search}</span></button>
</nav>
</header>
${body}
<footer class="bottom">
<p>${t.independent}</p>
<p>© 2026 Sondre Bogen-Straume. <a href="${REPO}/blob/main/LICENSE">${t.licence}</a></p>
<p><a href="${REPO}">${t.source}</a> <a href="${REPO}/issues/new/choose">${t.issues}</a></p>
</footer>
<dialog class="search" aria-label="${t.searchLabel}" data-hint="${t.searchHint}" data-none="${t.searchNone}" data-failed="${t.searchFailed}">
<div class="search-head"><input type="search" aria-label="${t.searchLabel}" placeholder="${t.searchLabel}" autocomplete="off" spellcheck="false"><button type="button">${t.close}</button></div>
<p role="status"></p>
<ul></ul>
</dialog>
</body>
</html>
`;
}

const menu = (page) => PAGES[page.lang].map(([group, list]) => `<p>${group}</p>\n<ul>${list.map(([name, , title]) => {
  const out = posix.join(DOCS[page.lang], name, '/');
  return `<li><a href="${from(page.out, out)}"${out === page.out ? ' aria-current="page"' : ''}>${esc(title)}</a></li>`;
}).join('')}</ul>`).join('\n');

function docPage(page) {
  const t = TEXT[page.lang];
  const { html, headings } = render(page, source(page));
  const same = pages.filter((p) => p.lang === page.lang);
  const other = pages.find((p) => p.lang !== page.lang && p.index === page.index);
  const toc = headings.filter((h) => h.depth === 2 || h.depth === 3);
  const step = (p, label, rel) => (p ? `<a rel="${rel}" href="${from(page.out, p.out)}"><span>${label}</span> ${esc(p.title)}</a>` : '<span></span>');
  const english = page.lang === 'nb' && page.file === 'CODE_OF_CONDUCT.md';
  const contents = toc.length < 2 ? '' : `<ul>${toc.map((h) => `<li class="d${h.depth}"><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ul>`;
  const first = plain(/<p>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '').replace(/\s+/g, ' ');
  const body = `<div class="docs">
<nav class="side" aria-label="${t.docs}">
${menu(page)}
</nav>
<main id="content">
<details class="menu"><summary>${t.menu}</summary>
${menu(page)}
</details>
${contents && `<details class="menu"><summary>${t.onThisPage}</summary>${contents}</details>`}
${english ? `<p class="note">${t.englishOnly}</p>` : ''}
<article class="prose"${english ? ' lang="en"' : ''}>
${html}</article>
<p class="edit"><a href="${REPO}/edit/main/${page.file}">${t.edit}</a></p>
<nav class="step" aria-label="${t.previous} / ${t.next}">${step(same[page.index - 1], t.previous, 'prev')}${step(same[page.index + 1], t.next, 'next')}</nav>
</main>
<nav class="toc" aria-label="${t.onThisPage}">${contents && `<p>${t.onThisPage}</p>${contents}`}</nav>
</div>`;
  return {
    html: layout({ lang: page.lang, out: page.out, other: other.out, title: headings[0].text, description: first.length > 200 ? `${first.slice(0, first.lastIndexOf(' ', 200))} …` : first, body }),
    sections: sections(page, html, headings),
  };
}

/** The front page's example: a page to pick from, the fields, and the code. Without JavaScript, everything is picked. */
function demo(lang) {
  const d = HOME[lang].demo;
  const pick = (key, tag, cls, text) => `<${tag}${cls ? ` class="${cls}"` : ''}><button type="button" data-pick="${key}">${esc(text)}</button></${tag}>`;
  return `<section class="demo" aria-label="${d.label}" data-done="${d.done}" data-hint="${d.hint}">
<div class="sample">
<p class="publisher">${d.publisher}</p>
${pick('title', 'h2', 'report-title', d.title)}
<ul class="authors">${d.authors.map((a) => pick('author', 'li', '', a)).join('')}</ul>
<dl><dt>${d.published}</dt>${pick('date', 'dd', 'published', d.date)}<dt>${d.number}</dt>${pick('number', 'dd', 'report-number', d.numberValue)}</dl>
${pick('abstract', 'p', 'summary', d.abstract)}
<p class="pick-hint" role="status">${d.hint}</p>
</div>
<div class="panel">
<div class="panel-head"><h2>${d.panel}</h2><button type="button" class="reset" hidden>${d.reset}</button></div>
<dl>${Object.keys(d.fields).map((key) => `<div data-field="${key}"><dt>${d.fields[key]}</dt><dd><span class="value">${esc(d.values[key])}</span><span class="empty">${d.empty}</span></dd><dd class="matches">${key === 'author' ? d.matches.two : d.matches.one}</dd></div>`).join('')}</dl>
<h2>${d.code}</h2>
<pre tabindex="0"><code>${Object.keys(d.fields).map((key) => `<span data-code="${key}">${highlight(DEMO_CODE[key], 'javascript')}\n</span>`).join('')}</code></pre>
</div>
</section>`;
}

function homePage(lang) {
  const h = HOME[lang];
  const page = { lang, out: lang === 'nb' ? 'nb/' : '', file: lang === 'nb' ? 'README.nb.md' : 'README.md' };
  const doc = ([name, anchor, text]) => `<a href="${from(page.out, posix.join(DOCS[lang], name, '/'))}${anchor ? `#${anchor}` : ''}">${text}</a>`;
  const shot = (name) => `docs/${lang === 'nb' ? 'nb/' : ''}screenshot-${name}.png`;
  // The steps are the same as in the README, so that they are only written once
  const install = /^## Insta.*\n\n([\s\S]*?)\n\n(?!\d|\s)/m.exec(read(page.file))[1];
  const index = /^\|[\s\S]*?\n(?=\n)/m.exec(read(lang === 'nb' ? 'docs/nb/README.md' : 'docs/README.md'))[0].split('\n').slice(2).filter(Boolean);
  const indexPage = { ...page, file: lang === 'nb' ? 'docs/nb/README.md' : 'docs/README.md' };
  const body = `<main id="content">
<section class="hero">
<h1>${h.title}</h1>
<p class="lead">${h.lead}</p>
<p class="actions"><a class="button" href="#install">${h.install}</a> ${doc([h.installMore[0], '', h.guide])}</p>
<p class="small">${h.browsers}</p>
</section>
${demo(lang)}
<section class="steps">
<h2>${h.stepsTitle}</h2>
<ol>${h.steps.map(([title, text]) => `<li><h3>${title}</h3><p>${text}</p></li>`).join('')}</ol>
</section>
${h.features.map((f) => `<section class="feature">
<div><h2>${f.title}</h2>${f.text.map((p) => `<p>${p}</p>`).join('')}<p>${doc(f.link)}</p></div>
${picture(page, shot(f.image), f.alt)}</section>`).join('\n')}
<section class="more">
<h2>${h.moreTitle}</h2>
<dl>${h.more.map(([title, text]) => `<div><dt>${title}</dt><dd>${text}</dd></div>`).join('')}</dl>
</section>
<section class="support">
<h2>${h.supportTitle}</h2>
<div class="table" tabindex="0"><table><thead><tr>${h.supportHead.map((c) => (c ? `<th scope="col">${c}</th>` : '<td></td>')).join('')}</tr></thead>
<tbody>${h.support.map(([head, ...cells]) => `<tr><th scope="row">${head}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
</section>
<section class="install" id="install">
<h2>${h.installTitle}</h2>
<div class="prose">
<p>${h.installNote}</p>
${render(page, install).html}<p>${doc(h.installMore)}</p>
</div>
</section>
<section class="privacy">
<h2>${h.privacyTitle}</h2>
<p>${h.privacy}</p>
<p>${doc(h.privacyMore)}</p>
</section>
<section class="index">
<h2>${h.docsTitle}</h2>
<ul>${index.map((row) => {
    const [link, text] = row.split('|').slice(1).map((c) => render(indexPage, c.trim()).html.replace(/<\/?p>|\n/g, ''));
    return `<li>${link}<span>${text}</span></li>`;
  }).join('')}</ul>
</section>
</main>`;
  return layout({ lang, out: page.out, other: lang === 'nb' ? '' : 'nb/', title: 'Zotero Translator Generator', description: TEXT[lang].description, body, home: true });
}

/** Shown for every address that does not exist, so all links are absolute. */
function notFound() {
  const base = new URL(SITE).pathname;
  const part = (lang) => `<section lang="${lang}"><h2>${TEXT[lang].notFound}</h2><p>${TEXT[lang].notFoundText} <a href="${base}${lang === 'nb' ? 'nb/' : ''}">${TEXT[lang].home}</a></p></section>`;
  return layout({ lang: 'en', out: '', other: 'nb/', title: TEXT.en.notFound, description: TEXT.en.notFoundText, absolute: base,
    body: `<main id="content" class="missing"><h1>404</h1>${part('en')}${part('nb')}</main>` });
}

/** Builds the whole website in an empty or new folder, and returns the files with HTML. */
export function buildSite(target) {
  const written = [];
  const write = (path, text) => {
    mkdirSync(dirname(join(target, path)), { recursive: true });
    writeFileSync(join(target, path), text);
    if (path.endsWith('.html')) written.push(path);
  };
  const copy = (file, path) => cpSync(join(root, file), join(target, path), { recursive: true });
  for (const lang of LANGS) {
    write(`${lang === 'nb' ? 'nb/' : ''}index.html`, homePage(lang));
    const index = [];
    for (const page of pages.filter((p) => p.lang === lang)) {
      const made = docPage(page);
      write(`${page.out}index.html`, made.html);
      index.push(...made.sections);
    }
    write(`search-${lang}.json`, JSON.stringify(index));
  }
  write('404.html', notFound());
  write('.nojekyll', '');
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    written.filter((f) => f !== '404.html').map((f) => `<url><loc>${SITE}${f.replace(/index\.html$/, '')}</loc></url>`).join('\n')}\n</urlset>\n`);
  for (const file of images) copy(file, `img/${imageName(file)}`);
  for (const size of [32, 96]) copy(`public/icon/${size}.png`, `img/icon-${size}.png`);
  for (const lang of LANGS) copy(`site/social-${lang}.png`, `img/social-${lang}.png`);
  copy('site/fonts', 'fonts');
  copy('site/style.css', 'style.css');
  copy('site/site.js', 'site.js');
  return written;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const target = resolve(process.argv[2] ?? join(root, '_site'));
  // Only a folder this script has made is emptied
  if (existsSync(target)) {
    if (!existsSync(join(target, '.nojekyll'))) throw new Error(`${target} exists and was not made by this script`);
    rmSync(target, { recursive: true });
  }
  console.log(`${buildSite(target).length} pages in ${target}`);
}
