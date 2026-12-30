// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Editing hand-written code from the settings: only the recognised part changes.

import { describe, expect, it } from 'vitest';
import { changeSettings, codeFromSettings, openCode, readCode, type CodeState } from '../src/lib/codeProject';
import { newCreator, newFileAttachment, uid, type TranslatorSpec } from '../src/lib/model';
import { buildPreservedFile, parseTranslatorFile } from '../src/lib/translatorFile';
import { importTranslator } from '../src/lib/importer';
import { asParsed } from '../src/lib/codeProject';
import { loadDoc, runTranslator } from './harness';
import { reportSpec } from './specs';
import { xpathToSelector } from '../src/lib/xpath';

const HEADER = '{\n\t"translatorID": "abc",\n\t"label": "Hand",\n\t"translatorType": 4,\n\t"target": "^https://example\\\\.org/"\n}\n';
const CODE = `// Written by hand; keep my comments
function getMeta(doc, name) {
	return attr(doc, \`meta[name="\${name}"]\`, 'content');
}

function detectWeb(doc, url) {
	if (url.includes('/article/')) return 'journalArticle';
	return false;
}

async function doWeb(doc, url) {
	let entry = new Zotero.Item('journalArticle');
	entry.title = getMeta(doc, 'DC.Title');   // odd   spacing stays
	if (/special/.test(url)) {
		entry.volume = text(doc, '.vol');
	}
	entry.pages = weird(doc).join('-');
	for (let a of doc.querySelectorAll('.author')) {
		entry.creators.push(ZU.cleanAuthor(a.textContent, 'author'));
	}
	entry.complete();
}

function weird(doc) {
	let out = [];
	for (let el of doc.querySelectorAll('.p')) if (el.dataset.x) out.push(el.dataset.x);
	return out;
}
`;

function open(code = CODE) {
  const r = importTranslator(HEADER + code);
  return openCode(r.parsed, r.spec);
}

function change(state: { spec: TranslatorSpec; code: CodeState }, fn: (s: TranslatorSpec) => void) {
  const next = structuredClone(state.spec);
  fn(next);
  const r = changeSettings(state.code, state.spec, next);
  return r.ok ? { ok: true as const, spec: next, code: r.code } : r;
}

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  expect(r).toMatchObject({ ok: true });
  return r as Extract<T, { ok: true }>;
}

describe('partial editing', () => {
  it('shows what it understands and marks the rest', () => {
    const { spec, code } = open();
    expect(code.text).toBe(CODE);
    expect(spec.fields.map((f) => f.field)).toEqual(['title', 'volume']);
    expect(code.info.links.find((l) => l.id === spec.fields[1].id)?.context).toBe('if (/special/.test(url))');
    expect(code.info.blocks.map((b) => [b.kind, b.label])).toEqual([['field', 'pages'], ['function', 'weird']]);
  });

  it('rewrites one value and leaves every other character alone', () => {
    const r = ok(change(open(), (s) => { s.fields[0].source = { kind: 'selector', selector: 'h1', attribute: '' }; }));
    expect(r.code.text).toBe(CODE.replace("getMeta(doc, 'DC.Title')", "ZU.trimInternal(text(doc, 'h1'))"));
  });

  it('keeps the condition when a conditional field changes', () => {
    const r = ok(change(open(), (s) => { s.fields[1].source = { kind: 'constant', value: '7' }; }));
    expect(r.code.text).toBe(CODE.replace("entry.volume = text(doc, '.vol')", "entry.volume = '7'"));
  });

  it('several edits after each other keep their places', () => {
    let state = open();
    for (const sel of ['.a', '.much-longer-selector', '.b']) {
      state = ok(change(state, (s) => { s.fields[0].source = { kind: 'selector', selector: sel, attribute: '' }; }));
      state = ok(change(state, (s) => { s.creators[0].selector = `${sel} span`; }));
    }
    expect(state.code.text).toContain("entry.title = ZU.trimInternal(text(doc, '.b'));   // odd   spacing stays");
    expect(state.code.text).toContain("for (let creator of doc.querySelectorAll('.b span'))");
    expect(state.code.text).toContain('entry.creators.push(');
    expect(state.code.text).not.toContain('item.creators');
    // Read again from scratch, the code gives the same settings
    const again = readCode(state.code, state.spec);
    const strip = (x: unknown) => JSON.stringify(x, (k, v) => (k === 'id' ? undefined : v));
    expect(strip(again.spec)).toBe(strip(state.spec));
  });

  it('adds and removes settings', () => {
    const start = open();
    const id = uid();
    const added = ok(change(start, (s) => { s.fields.push({ id, field: 'DOI', source: { kind: 'selector', selector: '.doi', attribute: '' }, fallbacks: [], transforms: [{ kind: 'doi' }], rules: [] }); }));
    expect(added.code.text).toContain("\tentry.DOI = ZU.cleanDOI(ZU.trimInternal(text(doc, '.doi'))) || '';\n\tentry.complete();");
    const edited = ok(change(added, (s) => { s.fields.find((f) => f.id === id)!.condition = { source: { kind: 'url' }, pattern: '/x/', negate: false }; }));
    expect(edited.code.text).toMatch(/if \(.*x.*test\(url\)\) \{\n\t\tentry\.DOI/);
    const removed = ok(change(edited, (s) => { s.fields = s.fields.filter((f) => f.id !== id); }));
    expect(removed.code.text).toBe(CODE);
    const noAuthors = ok(change(start, (s) => { s.creators = []; }));
    expect(noAuthors.code.text).not.toContain('creators');
    expect(noAuthors.code.text).toContain('weird(doc)');
  });

  it('adds nothing until a new setting has something to read', () => {
    const r = ok(change(open(), (s) => { s.fields.push({ id: 'n', field: 'issue', source: { kind: 'selector', selector: '', attribute: '' }, fallbacks: [], transforms: [], rules: [] }); s.creators.push(newCreator()); }));
    expect(r.code.text).toBe(CODE);
  });

  it('refuses what the code does in its own way', () => {
    expect(change(open(), (s) => { s.useEM = true; })).toEqual({ ok: false, reason: 'locked' });
    expect(change(open(), (s) => { s.fields[0].condition = { source: { kind: 'url' }, pattern: 'x', negate: false }; })).toEqual({ ok: false, reason: 'locked' });
    const broken = readCode({ ...open().code, text: 'function (' }, open().spec);
    expect(broken.code.error).toBeTruthy();
    expect(change(broken, (s) => { s.itemType = 'book'; })).toEqual({ ok: false, reason: 'syntax' });
  });

  it('adds helpers and tables when needed, and removes them again', () => {
    const start = open();
    const before = start.spec.fields[0].transforms;
    const r = ok(change(start, (s) => {
      s.fields[0].source = { kind: 'label', label: 'Tittel' };
      s.fields[0].transforms = [{ kind: 'map', name: 'NAMES', entries: [['a', 'b']], unmatched: 'keep' }];
    }));
    expect(r.code.text).toContain('var NAMES = {');
    expect(r.code.text).toContain('function getValueByLabel(');
    const back = ok(change(r, (s) => { s.fields[0].source = { kind: 'selector', selector: 'h1', attribute: '' }; s.fields[0].transforms = before; }));
    expect(back.code.text).toBe(CODE.replace("getMeta(doc, 'DC.Title')", "ZU.trimInternal(text(doc, 'h1'))"));
  });

  it('does not reuse a helper name the code has for something else', () => {
    const own = `${CODE}\nfunction getValueByLabel(x) {\n\treturn x + 1;\n}\n`;
    expect(change(open(own), (s) => { s.fields[0].source = { kind: 'label', label: 'T' }; })).toEqual({ ok: false, reason: 'helperConflict' });
  });

  it('keeps Windows line endings', () => {
    const r = ok(change(open(CODE.replace(/\n/g, '\r\n')), (s) => { s.creators[0].selector = '.x'; }));
    expect(r.code.text.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('generated code can be edited directly and still works', async () => {
    const start = codeFromSettings(reportSpec());
    const withFile = ok(change(start, (s) => { s.attachments.files.push(newFileAttachment({ selector: 'a.extra', kind: 'pdf', all: true })); }));
    const file = buildPreservedFile(asParsed(withFile.code), withFile.spec, []);
    const url = 'https://www.example.org/rapporter/1';
    const plain = await runTranslator(buildPreservedFile(asParsed(start.code), start.spec, []), loadDoc('report.html', url), url);
    const changed = await runTranslator(file, loadDoc('report.html', url), url);
    expect(changed.items[0].title).toBe(plain.items[0].title);
    expect(changed.items[0].title).toBeTruthy();
    expect(parseTranslatorFile(file).code).toContain("'a.extra'");
  });
});

describe('recognised patterns', () => {
  const field = (lines: string, extra = '') => {
    const { spec } = open(`function detectWeb(doc, url) {\n\treturn 'book';\n}\nfunction doWeb(doc, url) {\n\tvar item = new Zotero.Item('book');\n\t${lines}\n\titem.complete();\n}\n${extra}`);
    const f = spec.fields.find((x) => x.field === 'title');
    return f && { source: f.source, transforms: f.transforms };
  };
  const sel = (selector: string, attribute = '') => ({ kind: 'selector', selector, attribute });

  it.each<[string, string, unknown, unknown[]?]>([
    ['match group through a variable', "let m = text(doc, 'h1').match(/No (\\d+)/); if (m) item.title = m[1];", sel('h1'), [{ kind: 'regex', pattern: 'No (\\d+)' }]],
    ['element variable', "let el = doc.querySelector('.t'); item.title = el ? el.textContent.trim() : '';", sel('.t')],
    ['getElementById', "item.title = doc.getElementById('main').textContent;", sel('#main')],
    ['xpathText of an attribute', "item.title = ZU.xpathText(doc, '//meta[@name=\"title\"]/@content');", { ...sel('meta[name="title"]', 'content'), all: true, join: ', ' }],
    ['slice', "item.title = attr(doc, 'time', 'datetime').slice(0, 10);", sel('time', 'datetime'), [{ kind: 'regex', pattern: '^.{0,10}' }]],
    ['JSON-LD', "let ld = JSON.parse(text(doc, 'script[type=\"application/ld+json\"]')); item.title = ld.about.name;", { kind: 'jsonld', path: 'about.name' }],
  ])('%s', (_name, lines, source, transforms = []) => {
    expect(field(lines)).toEqual({ source, transforms });
  });

  it.each([
    ['another match group', "let m = text(doc, 'h1').match(/(a)(b)/); item.title = m[2];"],
    ['a variable set in a branch', "let x = text(doc, 'h1'); if (url) x = 'other'; item.title = x;"],
    ['a second match by index', "item.title = text(doc, 'h1', 1);"],
    ['a replace of only the first match', "item.title = text(doc, 'h1').replace(/a/, 'b');"],
    ['a relative address from XPath', "item.title = ZU.xpathText(doc, '//a/@href');"],
  ])('leaves %s to the code', (_name, lines) => {
    expect(field(lines)).toBeUndefined();
  });

  it.each([
    ['//div[@id="x"]/h1', 'div[id="x"] > h1'],
    ['//ul//a[contains(@class, "t")]', 'ul a[class*="t"]'],
    ['//td[1]/a', 'td:nth-of-type(1) > a'],
    ['//a[contains(@href, "a") or contains(@href, "b")]', 'a:is([href*="a"], [href*="b"])'],
    ['//a[@href and not(@rel)]', 'a[href]:not([rel])'],
    ['//h1 | //h2', 'h1, h2'],
  ])('XPath %s', (xpath, selector) => {
    expect(xpathToSelector(xpath)).toEqual({ selector, attribute: '' });
  });

  it.each(['//a[text()="x"]', '//a/following-sibling::b', '//a/text()', './/a', '(//a)[1]', '//div[h1]'])('XPath %s has no equivalent', (xpath) => {
    expect(xpathToSelector(xpath)).toBeNull();
  });
});
