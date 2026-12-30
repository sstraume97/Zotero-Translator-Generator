# Zotero's translators: what is supported

**English** · [Norsk](nb/zotero-translatorer.md)

This document is a reference for what Zotero's translator system supports. It covers the translator types, the file format, the API available to translator code, and the conventions in [zotero/translators](https://github.com/zotero/translators). What *the extension* covers of this is described in [Support and roadmap](support-and-roadmap.md).

The sources are Zotero's documentation ([zotero/zotero-docs](https://github.com/zotero/zotero-docs/tree/main/content/dev)), the type definitions in `index.d.ts` in zotero/translators, the repository's `AGENTS.md` and agent skills in `.agent/skills/`, and the code of the translators themselves (figures for use in the repository are from September 2026).

## Contents

1. [Four types of translators](#1-four-types-of-translators)
2. [The file format](#2-the-file-format)
3. [How Zotero chooses a translator](#3-how-zotero-chooses-a-translator)
4. [Web translators](#4-web-translators)
5. [Items: fields, people, tags, notes and attachments](#5-items-fields-people-tags-notes-and-attachments)
6. [Helper functions](#6-helper-functions)
7. [HTTP requests](#7-http-requests)
8. [Calling other translators](#8-calling-other-translators)
9. [Import, export and search translators](#9-import-export-and-search-translators)
10. [Other API](#10-other-api)
11. [Test cases](#11-test-cases)
12. [Conventions in zotero/translators](#12-conventions-in-zoterotranslators)
13. [Tools and agent skills](#13-tools-and-agent-skills)
14. [Sources](#14-sources)

---

## 1. Four types of translators

| Type | Bit | Task | Required functions |
|---|---|---|---|
| Import | 1 | Reads a file format (RIS, BibTeX, JSON, XML …) and makes items | `detectImport()`, `doImport()` |
| Export | 2 | Writes items to a file format | `doExport()` |
| Web | 4 | Gets metadata from a web page | `detectWeb(doc, url)`, `doWeb(doc, url)` |
| Search | 8 | Looks up an item from an identifier (DOI, ISBN, PMID …) through an external service | `detectSearch(items)`, `doSearch(items)` |

`translatorType` in the header is the sum of the bits. RIS and BibTeX are both import and export (3); COinS is both export and web (6). A search translator is *not* for websites with search pages; those are web translators that return `'multiple'`.

## 2. The file format

A translator file has three parts: a JSON header, the JavaScript code and the test cases.

### The header

| Key | Contents |
|---|---|
| `translatorID` | Stable GUID. Used for automatic updates and when other translators call this one. Use a new GUID when you copy a translator. |
| `label` | The name. |
| `creator` | The author or authors. |
| `target` | Web: regular expression for the addresses. For a domain only: end with `/`, so that proxy addresses don't match (Zotero removes the proxy part itself). Empty target = all pages (used by general translators such as DOI, with a high priority number). Import/export: the file extension (`bib`, `ris`). |
| `minVersion` / `maxVersion` | Lowest and highest Zotero version. Normally `"5.0"` and `""`. |
| `priority` | The lowest number wins (see [chapter 3](#3-how-zotero-chooses-a-translator)). |
| `configOptions` | Optional. Used by import/export: `dataMode` (`"rdf/xml"` → `Zotero.RDF`, `"xml/dom"` → `Zotero.getXML()`), `getCollections` (export gets collections), `async` (asynchronous export), `noteTranslator`. |
| `displayOptions` | Optional, export: `exportCharset`, `exportNotes`, `exportFileData`, `exportTags` give choices in the export dialog; some translators have their own (e.g. `useJournalAbbreviation`). |
| `inRepository` | `true` for translators distributed from zotero/translators. |
| `translatorType` | The sum of the type bits. |
| `browserSupport` | Environments the translator works in: `g` Gecko/Firefox, `c` Chrome/Chromium, `s` Safari, `i` Internet Explorer, `b` bookmarklet, `v` translation-server (including Wikipedia's Citoid). `"gcsibv"` is used by 623 of about 700 translators. |
| `lastUpdated` | UTC time `YYYY-MM-DD HH:MM:SS`. Must be updated for *every* change to the code; Zotero uses it to decide whether a translator should be updated. |

After the header comes the licence block. Translators in zotero/translators have the GNU Affero General Public License, version 3 or later.

### The test cases

```js
/** BEGIN TEST CASES **/
var testCases = [ … ]
/** END TEST CASES **/
```

The contents are strict JSON (double quotes, no trailing comma, no comments). See [chapter 11](#11-test-cases).

## 3. How Zotero chooses a translator

1. Zotero tests the `target` of all web translators against the address (without the proxy).
2. The translators that match are tried in order of priority (lowest number first). `detectWeb` is run; if it returns `false`, the next one is tried.
3. The first one that returns an item type or `'multiple'` is used, and the Zotero icon in the browser shows the type.

Guidelines for the `priority` of web translators:

| Priority | Use |
|---|---|
| 100 | One particular website (target with a domain) |
| 150 | Several journals on subdomains with the same layout |
| 200 | Several journals on subdomains with somewhat different layouts |
| 250 | Publishing system/library catalogue without a fixed domain, with very reliable detection |
| 260 | As above, with fairly reliable (mostly URL-based) checks |
| 270 | As above, with general URL checks (risk of false matches) |
| 300+ | Translators run on all pages, ordered by the quality of the metadata (unAPI 300, COinS 310, Embedded Metadata 320, DOI 400) |

## 4. Web translators

### `detectWeb(doc, url)`

Returns an item type (`'journalArticle'`, `'report'` …), `'multiple'` for pages with several items, or `false`. The function should be quick and make no network calls.

### `doWeb(doc, url)`

The entry point when the user saves. Can be `async`. The standard form from the template `.bin/templates/web.js`:

```js
async function doWeb(doc, url) {
	if (detectWeb(doc, url) == 'multiple') {
		let items = await Zotero.selectItems(getSearchResults(doc, false));
		if (!items) return;
		for (let url of Object.keys(items)) {
			await scrape(await requestDocument(url));
		}
	}
	else {
		await scrape(doc, url);
	}
}
```

### Important properties of the environment

- The translator gets a **static copy** of the document. It cannot click, run the page's own scripts or wait for content that is loaded later. Content fetched with JavaScript after the page has loaded must be fetched from the website's API with `requestJSON()` or the like.
- `fetch()` and `XMLHttpRequest` are not available; use `request*()` ([chapter 7](#7-http-requests)).
- **`Zotero.selectItems(items)`** shows Zotero's list to choose from. `items` is an object `{ id: title }`; it returns the chosen ones, or `null`/`false` if cancelled.
- **`Zotero.monitorDOMChanges(node, config?)`** asks Zotero to run the detection again when a part of the page changes. Used on pages built with JavaScript (single-page applications). 58 translators use it, typically `Z.monitorDOMChanges(doc.querySelector('app-root'))` in `detectWeb`.

## 5. Items: fields, people, tags, notes and attachments

```js
let item = new Zotero.Item('report');
item.title = '…';
item.complete();
```

`item.complete()` saves the item. An item that is not completed is discarded. A translator can save several items.

### Fields

- Which fields exist depends on the item type. They are listed in Zotero's schema ([zotero/zotero-schema](https://github.com/zotero/zotero-schema)) and in `index.d.ts`.
- Many fields are **type-specific versions of a base field**: `institution` (report), `university` (thesis) and `label` (audio recording) have the base field `publisher`; `nameOfAct` (statute), `caseName` (case) and `subject` (e-mail) have the base field `title`; `dateEnacted`/`dateDecided` have `date`; `reportNumber`, `billNumber` etc. have `number`.
- **`extra`**: free text. Zotero and citeproc read lines of the form `Key: value` as extra CSL fields (e.g. `Original Date: 1905`).
- **`accessDate`**: set automatically to the time of saving when the item has a `url`.
- **`libraryCatalog`**: set automatically to the translator's name if it is not set (except for web pages).
- **`url`**: should normally be the address of the page or a permanent link.

### People (`creators`)

```js
item.creators.push({ firstName: 'Kari', lastName: 'Nordmann', creatorType: 'author' });
item.creators.push(ZU.cleanAuthor('Nordmann, Kari', 'author', true));
item.creators.push({ lastName: 'Helsedirektoratet', creatorType: 'author', fieldMode: 1 });
```

`fieldMode: 1` means a single name field (institutions). Valid roles depend on the item type (`author`, `editor`, `contributor`, `translator`, `seriesEditor`, `sponsor`, `counsel` …; 29 in all).

### Tags (`tags`)

Strings or objects: `item.tags.push('Autism')` or `item.tags.push({ tag: 'Autism' })`.

### Notes (`notes`)

```js
item.notes.push({ note: '<h2>References</h2><p>…</p>' });
```

The note is HTML. Text from the page must be escaped (`ZU.htmlSpecialChars`).

### Attachments (`attachments`)

| Property | Meaning |
|---|---|
| `url` | The address the file is fetched from. |
| `document` | A document that is already loaded; used for a snapshot of the page without downloading it again (`{ title: 'Snapshot', document: doc }`). |
| `path` | File path (import only). |
| `title` | Title. Convention: generic titles such as “Full Text PDF” and “Snapshot”, without the name of the website. |
| `mimeType` | `'application/pdf'`, `'text/html'` etc. Decides how the file is handled. |
| `snapshot` | `false` saves a web page only as a link. |
| `proxy` | `false` stops Zotero from adding a proxy to the address (for addresses that are already right). |

Whether files are actually downloaded depends on the user's settings in Zotero.

### `seeAlso`

A list of related items; rarely used in web translators.

## 6. Helper functions

### Top-level functions

| Function | Description |
|---|---|
| `text(node, selector, index?)` | The text of the match, trimmed. Empty string if there is no match. `index` chooses a later match. |
| `attr(node, selector, attribute, index?)` | The value of the attribute of the match. |
| `innerText(node, selector, index?)` | Like `text`, but with `innerText` (takes the display into account). |
| `request`, `requestText`, `requestJSON`, `requestDocument` | See [chapter 7](#7-http-requests). |

`Z` is short for `Zotero`, and `ZU` for `Zotero.Utilities`.

### `Zotero.Utilities` (`ZU`)

| Area | Functions |
|---|---|
| Text | `trimInternal`, `trim`, `superCleanString`, `cleanTags` (removes HTML), `unescapeHTML`, `htmlSpecialChars`, `text2html`, `capitalizeTitle(s, force)`, `capitalizeName`, `removeDiacritics`, `ellipsize`, `lpad`, `levenshtein` |
| Names | `cleanAuthor(name, role, hasComma)` |
| Identifiers | `cleanDOI`, `cleanISBN(s, dontValidate?)`, `toISBN13`, `cleanISSN` |
| Dates | `strToISO` (to `YYYY-MM-DD`), `strToDate`, `formatDate` |
| Addresses | `cleanURL`, `isHTTPURL`, `urlToProxy`, `urlToProper` |
| Pages | `getPageRange('12–34')` |
| Schema | `itemTypeExists`, `fieldIsValidForType(field, type)`, `getCreatorsForType(type)` |
| Lists | `arrayUnique`, `arrayDiff`, `arrayEquals`, `deepCopy`, `isEmpty` |
| XPath | `xpath(elements, expression, namespaces?)`, `xpathText(…)` — discouraged in new code; use selectors |
| CSL | `itemToCSLJSON`, `itemFromCSLJSON` |
| OpenURL | `createContextObject`, `parseContextObject` |
| Deprecated | `doGet`, `doPost`, `processDocuments` — not to be used in new code |

## 7. HTTP requests

```js
let json = await requestJSON('https://api.example.org/items/1', { headers: { Accept: 'application/json' } });
let text = await requestText(url, { method: 'POST', body: 'a=1', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
let doc2 = await requestDocument(url);
let res = await request(url); // { status, headers, body }
```

Options: `method`, `headers`, `body` (string), `responseCharset`, `responseType` (`text`, `json`, `document`). The functions return promises and throw an error for status codes outside 2xx.

## 8. Calling other translators

```js
let translator = Zotero.loadTranslator('web');          // 'web' | 'import' | 'export' | 'search'
translator.setTranslator('951c027d-74ac-47d4-a107-9c3069ab7b48');
translator.setDocument(doc);                             // web
// translator.setString(ris);                            // import
// translator.setSearch({ DOI: '10.1000/xyz' });         // search
translator.setHandler('itemDone', (_obj, item) => {
	// correct the item
	item.complete();
});
await translator.translate();
```

| Method | Description |
|---|---|
| `setTranslator(id | ids)` | Chooses the translator. |
| `setDocument`, `setString`, `setSearch`, `setItems` | Input, by type. |
| `setHandler(type, fn)` | `itemDone` (each item), `done`, `error`, `select`, `translators`, `collectionDone`, `pageModified`, `debug`. |
| `getTranslators()` | Finds translators that match the input. |
| `getTranslatorObject()` | Gives access to the translator's exported object, e.g. to set `em.itemType` in Embedded Metadata before `em.doWeb(doc, url)`. |
| `translate()` | Runs it. |

Translators that are often called:

| Translator | ID | Type |
|---|---|---|
| Embedded Metadata | `951c027d-74ac-47d4-a107-9c3069ab7b48` | Web (Highwire Press, Dublin Core, OpenGraph, PRISM, eprints, JSON-LD and more) |
| DOI Content Negotiation | `b28d0d42-8549-4c6d-83fc-8382874a5cb9` | Search (DOI) |
| Crossref REST | `0a61e167-de9a-4f93-a68a-628b48855909` | Search |
| RIS | `32d59d2d-b65a-4da4-b0a3-bdd3cfb979e7` | Import/export |
| BibTeX | `9cb70025-a888-4a29-a210-93ec52da40d4` | Import/export |
| MARC | `a6ee60df-1ddc-4aae-bb25-45e0537be973` | Import |
| CSL JSON | `bc03b4fe-436d-4a1f-ba59-de4d2d7a63f7` | Import/export |
| MODS | `0e2235e7-babf-413c-9acf-f27cce5f059c` | Import/export |
| COinS | `05d07af9-105a-4572-99f6-a8e231c0daef` | Web/export |
| unAPI | `e7e01cac-1e37-4da6-b078-a0e8343b0e98` | Web |

`setSearch({ DOI: … })` without `setTranslator` lets Zotero choose the search translator itself.

## 9. Import, export and search translators

**Import:** `Zotero.read(length?)` reads the next line or a number of characters (`false` at the end). With `configOptions.dataMode`, the translator gets `Zotero.RDF` or `Zotero.getXML()`. Collections are made with `new Zotero.Collection()` and `collection.complete()`. `Zotero.setProgress(percent)` shows progress.

**Export:** `Zotero.nextItem()` and `Zotero.nextCollection()` (with `getCollections`) iterate; `Zotero.write(text)` writes. The choices in `displayOptions` are read with `Zotero.getOption('exportNotes')` and the like.

**Search:** `detectSearch(items)` decides whether the input can be looked up; `doSearch(items)` fetches and completes items. Valid search fields: `DOI`, `ISBN`, `PMID`, `arXiv`, `identifiers`, `contextObject`, `adsBibcode`, `ericNumber`, `openAlex`.

## 10. Other API

| API | Description |
|---|---|
| `Zotero.debug(text, level?)` | Writes to Zotero's debug log. |
| `Zotero.getOption(name)` | Options set by whoever calls the translator. |
| `Zotero.getHiddenPref(name)` | Hidden preference in Zotero. |
| `Zotero.isBookmarklet`, `isConnector`, `isServer` | Which environment the translator runs in. |
| `Zotero.parentTranslator` | The ID of the translator that called this one. |
| `Zotero.done()`, `Zotero.wait()` | Older mechanism for asynchronous code; newer translators use `async`/`await`. |

## 11. Test cases

| Type | Input | Expected |
|---|---|---|
| `web` | `"url"` | List of items, or `"multiple"` |
| `import` | `"input"` (text) | List of items |
| `search` | `"input"` (object, e.g. `{ "DOI": "…" }`) | List of items |

- `"defer": true` waits before the test is run, for pages that are built after loading (used in about 230 test cases).
- Export tests are not supported by the automatic test runs.
- The tests are made with tools, not by hand: the *Testing* tab in Scaffold, or `node .bin/create-test.mjs` in zotero/translators.
- Zotero runs all tests daily to find websites that have changed.
- At least one test for a single page and one for a list page (if supported) are expected when you submit a translator.

## 12. Conventions in zotero/translators

- **Analysing the website:** don't fetch pages with curl/WebFetch (modern pages give unreadable HTML generated by JavaScript). Use browser-based tools (`inspect-page`, `capture-api`).
- **Approach, in order of priority:** (1) Embedded Metadata when the page has `citation_*`/Dublin Core/good JSON-LD, corrected in `itemDone`; (2) DOI lookup; (3) the website's API; (4) scraping HTML as a last resort; (5) combinations.
- **Selectors:** avoid classes that look presentational or generated (`.text-bold`, hash classes).
- **Code:** concise; many translators are 50–100 lines, and more than 1,000 lines is a warning sign. `detectWeb`/`getSearchResults`/`doWeb`/`scrape` as in the template.
- **Attachments:** generic titles (“Full Text PDF”, “Snapshot”); snapshot with `document: doc`.
- **`lastUpdated`** is updated for every change (`node .bin/update-metadata.mjs`).
- **Lint** with the repository's ESLint setup (`npm run lint`), which checks the header, the test cases and unused variables, among other things.
- **Deleted translators:** the ID is added to `deleted.txt`, and the number on the first line is increased; otherwise a dead translator stays with the users.
- **Pull request** from a branch of your own, with a short description.

## 13. Tools and agent skills

**Scaffold** is Zotero's built-in editor (*Tools → Developer → Translator Editor*): code, metadata, running `detectWeb`/`doWeb` on a page, and making and running test cases.

zotero/translators has command-line tools in `.bin/` and **agent skills** in `.agent/skills/` (also `.agents/skills/` and `.claude/skills/`), which describe the workflow for AI assistants and people:

| Skill | Purpose | Tools |
|---|---|---|
| `develop-web-translator` | Making a web translator: gathering information, analysing the website, choosing an approach, initialising, writing code, making tests, verifying | `init-translator.mjs --type web` |
| `develop-import-translator` | Making an import translator | `init-translator.mjs --type import` |
| `develop-export-translator` | Making an export translator | `init-translator.mjs --type export` |
| `develop-search-translator` | Making a search translator (identifier lookup) | `init-translator.mjs --type search` |
| `inspect-page` | Examining a page in a real browser: screenshot, meta tags (incl. JSON-LD and COinS), accessibility tree, testing selectors and JavaScript | `inspect-page.mjs <url> [--selector …] [--eval …]` |
| `capture-api` | Capturing network traffic and making an OpenAPI description of the website's API | `capture-har.mjs <url>` |
| `create-test` | Making or updating test cases by running the translator on real pages | `create-test.mjs <file> --url <url>` |
| `verify-translator` | Updating `lastUpdated`, linting, running the tests (with Zotero Connector in Chrome), handling `deleted.txt`, making a PR | `update-metadata.mjs`, `npm run lint`, `run-tests.mjs` |

The tools use real Chrome. For websites behind Cloudflare or similar, `--headed` must be used, otherwise all tests fail with “Detection failed”.

## 14. Sources

- [Zotero: Translators](https://www.zotero.org/support/dev/translators) and [Writing Translator Code](https://www.zotero.org/support/dev/translators/coding)
- [zotero/zotero-docs: dev/translators](https://github.com/zotero/zotero-docs/tree/main/content/dev) (including `translators.md`, `translators/coding.md`, `translators/priority.md`, `translators/testing.md`, `translators/functions.md`)
- [zotero/translators](https://github.com/zotero/translators): `index.d.ts`, `AGENTS.md`, `.bin/templates/`, [`.agent/skills/`](https://github.com/zotero/translators/tree/master/.agent/skills)
- [zotero/zotero-schema](https://github.com/zotero/zotero-schema): item types, fields and roles
- [zotero/translate](https://github.com/zotero/translate): the translation engine
- [Scaffold](https://www.zotero.org/support/dev/translators/scaffold)
- [Exposing metadata](https://www.zotero.org/support/dev/exposing_metadata)
- [Citoid: Creating Zotero translators](https://www.mediawiki.org/wiki/Citoid/Creating_Zotero_translators)
