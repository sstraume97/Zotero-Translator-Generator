# Generated code reference

**English** · [Norsk](nb/generert-kode.md)

This document describes the translator files the extension makes: the structure of the file, what code each setting gives, the embedded settings block and the format of the test cases. The code follows the template `.bin/templates/web.js` and the conventions in [zotero/translators](https://github.com/zotero/translators). Generated files are checked against the ESLint setup the repository uses for submissions. The excerpts below are made by the generator itself, mostly from [`examples/`](../examples/), and therefore contain some Norwegian names and texts.

## Contents

1. [The structure of the file](#1-the-structure-of-the-file)
2. [The header](#2-the-header)
3. [The licence block](#3-the-licence-block)
4. [The functions](#4-the-functions)
5. [Type rules](#5-type-rules)
6. [Fields](#6-fields)
7. [People, tags and notes](#7-people-tags-and-notes)
8. [Attachments](#8-attachments)
9. [The Embedded Metadata variant](#9-the-embedded-metadata-variant)
10. [Helper functions](#10-helper-functions)
11. [The embedded settings block](#11-the-embedded-settings-block)
12. [The test cases](#12-the-test-cases)

---

## 1. The structure of the file

A generated file has these parts, in this order:

| Part | Contents | Always included? |
|---|---|---|
| Header | JSON object with the translator's metadata | Yes |
| Licence block | Comment with the AGPL licence and a copyright line | Yes |
| Tables (`var DOMSTOLER = {…}`) | The tables for *Look up in table* | Only when the clean-up is used |
| `ITEM_TYPES` and `getVariant` | The type rules | Only with type rules |
| `detectWeb` | Decides whether and how the page can be saved | Yes |
| `getSearchResults` | Finds the results on list pages | Only when *List/search pages* is on and *Result links* is filled in |
| `doWeb` | The entry point when the user saves | Yes |
| `scrape` | Makes the item from one page | Yes |
| `getValueByLabel`, `getTextWithout`, `fillTemplate`, `formatDate`, `getJSONLD` | Helper functions | Only when the sources or clean-ups are used |
| Settings block | The settings as a comment | Only when *Embed settings in the file* is on |
| Test cases | `var testCases = [...]` between fixed markers | Yes (an empty list if there are no tests) |

Indentation is tabs, and strings use single quotes, as in zotero/translators.

## 2. The header

```json
{
	"translatorID": "b7e3c1a2-5d4f-4e6a-9c8b-1f2e3d4c5b6a",
	"label": "Regjeringen.no (eksempel)",
	"creator": "Sondre Bogen-Straume",
	"target": "^https?://www\\.regjeringen\\.no/",
	"minVersion": "5.0",
	"maxVersion": "",
	"priority": 100,
	"inRepository": true,
	"translatorType": 4,
	"browserSupport": "gcsibv",
	"lastUpdated": "2026-09-23 10:00:00"
}
```

| Key | Source | Description |
|---|---|---|
| `translatorID` | *Translator ID* | Unique UUID. |
| `label` | *Name (label)* | The name shown in Zotero. |
| `creator` | *Your name (creator)* | The author. |
| `target` | *Target (URL regex)* | Regular expression for the addresses the translator is considered for. Backslashes are doubled in JSON. |
| `minVersion` | Fixed: `"5.0"` | Lowest Zotero version. |
| `maxVersion` | Fixed: `""` | No upper limit. |
| `priority` | *Priority* | The lower number wins when several translators match. |
| `inRepository` | Fixed: `true` | As for translators in zotero/translators. |
| `translatorType` | Fixed: `4` | Web translator. |
| `browserSupport` | Fixed: `"gcsibv"` | Gecko, Chrome, Safari, Internet Explorer, bookmarklet and translation-server (`v`, used by e.g. Wikipedia's Citoid). |
| `lastUpdated` | The time the code was made, UTC | Format `YYYY-MM-DD HH:MM:SS`. Zotero uses the field to decide which version is newest. |

In the mode *Edit the code*, `translatorID`, `label`, `creator`, `target`, `priority` and `lastUpdated` come from the panel, while the rest of the original header is kept (see [Editing existing translators](editing-existing.md#5-two-ways-to-save)).

## 3. The licence block

The standard block from zotero/translators with the GNU Affero General Public License, version 3 or later. The copyright line is made from the current year and *Your name*:

```
Copyright © 2026 Sondre Bogen-Straume
```

The licence applies to the translator that is made. It is the same as for the extension itself (AGPL-3.0 or later), but the copyright line in the translator is for the person who made the translator.

## 4. The functions

### `detectWeb(doc, url)`

The form depends on the settings under *Detection* and on whether type rules are in use. When both a URL pattern and an element are set, they are combined with `&&`. With one item type, the type is returned directly (`return 'report';`); with type rules and a default type, `ITEM_TYPES[getVariant(doc, url)]` is returned; with type rules without a default type, the rule match is checked first (see [chapter 5](#5-type-rules)).

Parameters that are not used get `_` in front of the name, as zotero/translators' lint requires: `_url` when only an element is checked, and `_doc, _url` when there are no conditions or type rules. An unused `doc` before a used `url` is allowed and keeps its name.

**No conditions, no list pages** – all pages within the target are single items:

```js
function detectWeb(_doc, _url) {
	return 'report';
}
```

**URL pattern** (`/rapporter/[^/?#]+`):

```js
function detectWeb(doc, url) {
	if (/\/rapporter\/[^/?#]+/.test(url)) {
		return 'report';
	}
	return false;
}
```

Slashes in the pattern are escaped automatically in the regex literal.

**Element that must exist, with type rules** (Regjeringen.no):

```js
function detectWeb(doc, url) {
	if (doc.querySelector('meta[name="DC.Title"]')) {
		return ITEM_TYPES[getVariant(doc, url)];
	}
	return false;
}
```

**URL pattern, element and list pages:**

```js
function detectWeb(doc, url) {
	if (/\/rapporter\/[^/?#]+/.test(url) && doc.querySelector('article.publication')) {
		return 'report';
	}
	else if (getSearchResults(doc, true)) {
		return 'multiple';
	}
	return false;
}
```

**Only list pages, no conditions** – the result links decide:

```js
function detectWeb(doc, _url) {
	if (getSearchResults(doc, true)) {
		return 'multiple';
	}
	return 'report';
}
```

### `getSearchResults(doc, checkOnly)`

The same form as in zotero/translators' template, with the selector from *Result links*. The key is the complete address of the link; the value is the link text, shown in Zotero's list. Links without an address or text are skipped.

```js
function getSearchResults(doc, checkOnly) {
	var items = {};
	var found = false;
	var rows = doc.querySelectorAll('ul.results h3 > a');
	for (let row of rows) {
		let href = row.href;
		let title = ZU.trimInternal(row.textContent);
		if (!href || !title) continue;
		if (checkOnly) return true;
		found = true;
		items[href] = title;
	}
	return found ? items : false;
}
```

### `doWeb(doc, url)`

**Without list pages:**

```js
async function doWeb(doc, url) {
	await scrape(doc, url);
}
```

**With list pages**, the translator fetches each chosen page with `requestDocument` and runs `scrape` on it:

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

Pages fetched with `requestDocument` are the static HTML from the server. Content the website adds with JavaScript after the page has loaded is not there. See [Troubleshooting](troubleshooting.md#the-preview-is-right-but-list-pages-give-empty-items).

### `scrape(doc, url)`

**Without Embedded Metadata**, a new item is created, the fields are filled in, and the item is saved:

```js
async function scrape(doc, url = doc.location.href) {
	let item = new Zotero.Item('report');
	// fields, people, tags, attachments
	item.complete();
}
```

With type rules, the item type is decided first:

```js
async function scrape(doc, url = doc.location.href) {
	let variant = getVariant(doc, url);
	let item = new Zotero.Item(ITEM_TYPES[variant] || 'webpage');
	…
}
```

`|| 'webpage'` is the default type, and is also used when a page from a list matches no rule.

**With Embedded Metadata**, see [chapter 9](#9-the-embedded-metadata-variant).

## 5. Type rules

With type rules, the file gets a table of item types and a function that finds the rule for the page. The key of each rule is the name of the rule in lower case, with æ/ø/å converted and other characters replaced by `_` (e.g. “Avgjørelse” → `avgjorelse`). The default type has the key `default`.

```js
var ITEM_TYPES = {
	nou: 'book',
	proposisjon: 'book',
	melding: 'book',
	rundskriv: 'statute',
	dokument: 'document',
	default: 'webpage'
};

function getVariant(doc) {
	if (/^nou$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'nou';
	if (/^(budsjett)?proposisjon$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'proposisjon';
	…
	return 'default';
}
```

| Condition | Code |
|---|---|
| URL matches | `if (/\/Innstillinger\//.test(url)) return 'innstilling';` |
| Element exists | `if (doc.querySelector('.case-header')) return 'avgjorelse';` |
| Value matches | `if (/^nou$/i.test(<source>)) return 'nou';` (the flag `i`: ignores upper and lower case) |

- `getVariant` only gets the parameter `url` when a rule uses the address, because zotero/translators' lint does not allow unused parameters. The calls are always `getVariant(doc, url)`.
- If pages that match no rule should **not be detected**, `default` is missing from `ITEM_TYPES`, `getVariant` returns `''`, and `detectWeb` checks the result:

```js
	let variant = getVariant(doc, url);
	if (variant) {
		return ITEM_TYPES[variant];
	}
```

### “Applies to” in the code

Fields, people and attachments that do not apply to all types are wrapped in a check of `variant`. Consecutive lines with the same check share one block:

```js
	if (['nou', 'proposisjon', 'melding'].includes(variant)) {
		item.shortTitle = attr(doc, 'meta[property="og:title"]', 'content');
	}
	if (variant == 'nou') {
		item.series = 'Norges offentlige utredninger';
		item.seriesNumber = (attr(doc, 'meta[property="og:title"]', 'content').match(/^NOU\s+(\d{4}:\s*\d+)/) || [])[1] || '';
	}
```

**Field names per type.** A field is written with the right name for each item type, and left out for types that do not have it. A title that applies to all types in the Regjeringen.no example therefore becomes two blocks, because statutes call the field `nameOfAct`:

```js
	if (['nou', 'proposisjon', 'melding', 'dokument', 'default'].includes(variant)) {
		item.title = (attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content')).replace(/\s+-\s+/g, ' ');
	}
	if (variant == 'rundskriv') {
		item.nameOfAct = (attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content')).replace(/\s+-\s+/g, ' ');
	}
```

## 6. Fields

### Sources

The table shows the code without Embedded Metadata (direct assignment).

| Source | Code |
|---|---|
| Element on page, **text** | `item.title = ZU.trimInternal(text(doc, 'h1'));` |
| Element on page, text with **Ignore elements** | `item.abstractNote = getTextWithout(doc, '.snl-summary', 'h2, .snl-lastchanged');` |
| Element on page, **all matches** | `item.extra = Array.from(doc.querySelectorAll('p.morTag_mf'), el => ZU.trimInternal(el.textContent)).filter(Boolean).join('\n');` |
| Element on page, `href` or `src` | `item.url = (doc.querySelector('a.permalink')?.href \|\| '');` |
| Element on page, other attribute | `item.date = attr(doc, 'time', 'datetime');` |
| Meta tag | `item.title = attr(doc, 'meta[name="citation_title"]', 'content');` |
| Label in a fact box | `item.codeNumber = getValueByLabel(doc, 'Dato');` |
| JSON-LD | `item.title = getJSONLD(doc, 'headline');` |
| Put together (template) | `item.nameOfAct = fillTemplate('{type} {dato} [nr. {nr}] {tittel}', { type: …, dato: …, nr: …, tittel: … });` |
| Fixed value | `item.place = 'Oslo';` |
| Page URL | `item.url = url;` |
| With fallback sources | `item.title = attr(doc, 'meta[name="DC.Title"]', 'content') \|\| attr(doc, 'meta[property="og:title"]', 'content');` |

- `text()` and `attr()` are Zotero's own helper functions. They return an empty string when the selector does not match, and use the first match when there are several.
- `href` and `src` are read from the DOM property and not from the attribute, so that relative links become complete addresses.
- `ZU.trimInternal()` removes superfluous spaces and line breaks from the text.
- With *all matches*, attributes are read with `el.getAttribute(…)` (or `el.href`), and empty values are removed with `filter(Boolean)`.
- Without Embedded Metadata, `item.url = url;` is added automatically for types that have the field `url`, when it is not mapped.
- Fields that do not exist for the item type are left out. If a field is mapped several times for the same type, the first mapping is used.
- Sources that do not read anything yet (an element without a selector, an empty label, path or template) give `''`. A field where none of the sources read anything is left out completely.
- In a template, each part is an expression in the object given to `fillTemplate`. Keys have no quotes when they are valid names, as zotero/translators' lint requires (`quote-props`).

### Conditions

With **Only when…**, the lines of the field are put in an `if`. The pattern gets the flag `i`, and *does not match* gives `!`:

```js
if (/ - /i.test(attr(doc, 'meta[name="DC.Title"]', 'content'))) {
	item.shortTitle = attr(doc, 'meta[property="og:title"]', 'content');
}
if (!/retracted/i.test(ZU.trimInternal(text(doc, 'p.status')))) {
	…
}
```

With type rules, the `if` is inside the block for the types the field applies to.

### Clean-ups

Clean-ups are put around the expression in order. `X` stands for the expression before (the source, possibly with fallback sources).

| Clean-up | Code |
|---|---|
| Extract (regex), without a group | `(X.match(/IS-\d+/) \|\| [])[0] \|\| ''` |
| Extract (regex), with a group | `(X.match(/IS-(\d+)/) \|\| [])[1] \|\| ''` |
| Replace (regex) | `X.replace(/\s+/g, ' ')` |
| Date → ISO | `ZU.strToISO(date) \|\| date` (the value is first put in a variable, see below) |
| Clean DOI | `ZU.cleanDOI(X) \|\| ''` |
| Clean ISBN | `ZU.cleanISBN(X) \|\| ''` |
| Clean ISSN | `ZU.cleanISSN(X) \|\| ''` |
| Title Case | `ZU.capitalizeTitle(X.toLowerCase(), true)` |
| Add prefix | `'IS ' + X` |
| Add suffix | `X + '/2024'` |
| Look up in table, *keep the value* | `DOMSTOLER[court] \|\| court` (the value is first put in a variable, see below) |
| Look up in table, *empty* | `DOMSTOLER[X] \|\| ''` |
| Write out date | `formatDate(X, 'nb')` or `formatDate(X, 'en')` |

- If `X` is not a simple function call or a variable, it is put in parentheses, so that the operators are applied in the right order (e.g. `(a || b).replace(…)`).
- *Date → ISO* and *Look up in table* with *keep the value* use the value twice (the original text is kept when Zotero does not understand the date, or the value is not in the table). The value is therefore first put in a variable with the same name as the field:

```js
let date = ZU.trimInternal(text(doc, 'dd.published'));
item.date = ZU.strToISO(date) || date;

let court = (url.match(/\/avgjorelse\/([a-z]+)-/) || [])[1] || '';
item.court = DOMSTOLER[court] || court;
```

  Inside a template, the expression is repeated instead, because each part is one expression: `DOKUMENTTYPER[(url.match(…) || [])[1] || ''] || ((url.match(…) || [])[1] || '')`.

- Strings are escaped (`'`, `\`, line breaks), and regex patterns are written as literals with escaped slashes. An invalid pattern is written as `new RegExp('…')` instead, so that the rest of the file is still valid JavaScript. The error then only occurs when Zotero runs the line, and the panel warns about it (see the [User guide](user-guide.md#511-code)).

## 7. People, tags and notes

### People

One loop per row of people. The role and the name format decide the call:

```js
// First Last
for (let creator of doc.querySelectorAll('ul.authors li.author')) {
	item.creators.push(ZU.cleanAuthor(ZU.trimInternal(creator.textContent), 'author'));
}

// Last, First
for (let creator of doc.querySelectorAll('.author')) {
	item.creators.push(ZU.cleanAuthor(ZU.trimInternal(creator.textContent), 'author', true));
}

// Organisation / single field
for (let creator of doc.querySelectorAll('.author')) {
	item.creators.push({ lastName: ZU.trimInternal(creator.textContent), creatorType: 'author', fieldMode: 1 });
}
```

With **Read** set to an attribute (here `content` from a meta tag):

```js
for (let creator of doc.querySelectorAll('meta[name="DC.Creator"]')) {
	let name = ZU.trimInternal(creator.getAttribute('content') || '');
	if (name) item.creators.push({ lastName: name, creatorType: 'author', fieldMode: 1 });
}
```

With **Split on (regex)** (here `,|\bog\b`), an inner loop is added. The pattern gets the flag `i`, and empty parts are skipped:

```js
for (let creator of doc.querySelectorAll('.editors')) {
	for (let name of creator.textContent.split(/,|\bog\b/i)) {
		name = ZU.trimInternal(name);
		if (name) item.creators.push(ZU.cleanAuthor(name, 'editor'));
	}
}
```

**Clean-up of each name** is put around the name after splitting (or around the text of the element without splitting):

```js
for (let creator of doc.querySelectorAll('#metaField_rettsmedlemmer')) {
	for (let name of creator.textContent.split(/,\s*|\s+og\s+/i)) {
		name = (ZU.trimInternal(name).replace(/^(Dommerne|Dommer)\s+/g, '')).replace(/\.$/g, '');
		if (name) item.creators.push(ZU.cleanAuthor(name, 'author'));
	}
}
```

With **From: One value**, the name is read from the source, with the clean-ups around it. The variable is named after the role (`authorName`, `editorName` …), with a number when the same role is used several times:

```js
let authorName = getValueByLabel(doc, 'Departement');
if (authorName) item.creators.push({ lastName: authorName, creatorType: 'author', fieldMode: 1 });
```

With *Split on*, it becomes a loop over the parts of the value:

```js
for (let name of getJSONLD(doc, 'author.name').split(/;/i)) {
	name = ZU.trimInternal(name);
	if (name) item.creators.push(ZU.cleanAuthor(name, 'author'));
}
```

### Tags

```js
// Text from each element
for (let tag of doc.querySelectorAll('ul.tags a')) {
	item.tags.push(ZU.trimInternal(tag.textContent));
}

// Attribute, split on commas
for (let tag of doc.querySelectorAll('meta[name="DC.Subject"]')) {
	for (let name of (tag.getAttribute('content') || '').split(/,/)) {
		name = ZU.trimInternal(name);
		if (name) item.tags.push(name);
	}
}

// One value, split on full stops
for (let name of getTextWithout(doc, '#metaField_stikkord', 'a').split(/\.\s*/)) {
	name = ZU.trimInternal(name);
	if (name) item.tags.push(name);
}
```

Clean-ups of each tag are put around `ZU.trimInternal(name)`, as for people.

### Notes

Each note is read like a field (source, fallback sources, clean-ups) into a variable (`note`, `note2` …). The text is escaped with Zotero's `ZU.htmlSpecialChars`, and line breaks become `<br>`. The heading is escaped when the code is made:

```js
let note = ZU.trimInternal(text(doc, '#metaField_henvisning')).replace(/\s*\|\s*/g, '\n');
if (note) item.notes.push({ note: '<h2>Henvisninger i teksten</h2><p>' + ZU.htmlSpecialChars(note).replace(/\n/g, '<br>') + '</p>' });
```

## 8. Attachments

The snapshot uses the page that is already loaded, as zotero/translators recommends:

```js
item.attachments.push({ title: 'Snapshot', document: doc });
```

Files and links give one loop per row. A shared set (`seen`) makes sure that the same address is only attached once:

```js
let seen = new Set();
for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
	let fileURL = link.href;
	if (!fileURL || seen.has(fileURL) || !/\.pdf$/i.test(fileURL)) continue;
	seen.add(fileURL);
	item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'Fulltekst PDF', mimeType: 'application/pdf' });
	break;
}
if (variant == 'nou') {
	for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
		…
		item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'Vedlegg PDF', mimeType: 'application/pdf' });
	}
}
```

| Setting | Code |
|---|---|
| *First match only* | `break;` after the first attachment |
| *All matches* | no `break` |
| *Address from* `href`/`src` | `let fileURL = link.href;` / `link.src` |
| *Address from* another attribute | `let fileURL = link.getAttribute('content');` and `if (fileURL) fileURL = new URL(fileURL, url).href;` |
| *Only addresses matching* | `!/…/i.test(fileURL)` in the `continue` condition |
| *Title from link text* | `title: ZU.trimInternal(link.textContent) \|\| 'Fallback'` |
| *Fixed title* | `title: 'Fulltekst (PDF)'` |
| *Link only* | `{ url: fileURL, title: …, mimeType: 'text/html', snapshot: false }` |
| *Other file* | no `mimeType` |

| Type | `mimeType` | Standard title |
|---|---|---|
| PDF | `application/pdf` | Full Text PDF |
| Word | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | Word Document |
| Excel | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` | Spreadsheet |
| PowerPoint | `application/vnd.openxmlformats-officedocument.presentationml.presentation` | Presentation |
| EPUB | `application/epub+zip` | EPUB |
| HTML | `text/html` | Full Text HTML |
| Other file | (none) | Attachment |
| Link only | `text/html` with `snapshot: false` | Link |

## 9. The Embedded Metadata variant

With *Start from Embedded Metadata* on, Embedded Metadata (ID `951c027d-74ac-47d4-a107-9c3069ab7b48`) is loaded and run on the page. The item type is set on the EM object, and your fields are inserted in the `itemDone` handler before the item is saved. This is the pattern zotero/translators recommends for pages with standardised meta tags.

```js
async function scrape(doc, url = doc.location.href) {
	let translator = Zotero.loadTranslator('web');
	// Embedded Metadata
	translator.setTranslator('951c027d-74ac-47d4-a107-9c3069ab7b48');
	translator.setDocument(doc);
	translator.setHandler('itemDone', (_obj, item) => {
		let title = ZU.trimInternal(text(doc, 'article h1.publication-title'));
		if (title) item.title = title;
		let date = ZU.trimInternal(text(doc, 'dd.published'));
		date = ZU.strToISO(date) || date;
		if (date) item.date = date;
		item.place = 'Oslo';
		item.creators = [];
		for (let creator of doc.querySelectorAll('ul.authors li.author')) {
			item.creators.push(ZU.cleanAuthor(ZU.trimInternal(creator.textContent), 'author'));
		}
		item.tags = [];
		for (let tag of doc.querySelectorAll('ul.tags a')) {
			item.tags.push(ZU.trimInternal(tag.textContent));
		}
		item.attachments = item.attachments.filter(a => a.mimeType != 'application/pdf');
		let seen = new Set();
		for (let link of doc.querySelectorAll('a.download')) {
			…
		}
		item.complete();
	});

	let em = await translator.getTranslatorObject();
	em.itemType = 'report';
	await em.doWeb(doc, url);
}
```

With type rules, `let variant = getVariant(doc, url);` comes first in `scrape`, then `em.itemType = ITEM_TYPES[variant] || 'webpage';`, and the handler uses `variant` in the same way as without EM.

| Part | Without EM | With EM |
|---|---|---|
| Fields from the page | Assigned directly | Assigned only if the value is not empty (`if (title) item.title = title;`), so that EM's value is kept otherwise |
| Fixed values | Assigned | Assigned (always override) |
| `url` | Added automatically | Set by EM |
| People | Added | `item.creators = [];` first (for the types the rows of people apply to), so that your people replace EM's |
| Tags | Added | `item.tags = [];` first |
| Snapshot | Added if on | EM adds it; removed with `filter` if off |
| PDF | Added from the attachment rows | EM's PDF is removed when a PDF row applies, and the rows are added |

## 10. Helper functions

Only included when they are used, and placed after `scrape`.

**Label in a fact box:**

```js
function getValueByLabel(doc, label) {
	label = label.toLowerCase();
	for (let el of doc.querySelectorAll('dt, th, td, strong, b, label, span, div')) {
		if (ZU.trimInternal(el.textContent).replace(/:$/, '').toLowerCase() != label) continue;
		if (el.nextElementSibling) return ZU.trimInternal(el.nextElementSibling.textContent);
		let rest = ZU.trimInternal(el.parentNode.textContent.replace(el.textContent, ''));
		if (rest) return rest.replace(/^:\s*/, '');
	}
	return '';
}
```

**Text without certain child elements:**

```js
function getTextWithout(doc, selector, exclude) {
	let el = doc.querySelector(selector);
	if (!el) return '';
	el = el.cloneNode(true);
	for (let child of el.querySelectorAll(exclude)) child.remove();
	return ZU.trimInternal(el.textContent);
}
```

The element is cloned, so that the document itself is not changed.

**Put together (template):**

```js
function fillTemplate(template, values) {
	let fill = text => text.replace(/\{(\w+)\}/g, (_, name) => values[name] || '');
	// Optional parts in [ ] are left out when one of their values is empty
	let kept = template.replace(/\[([^\]]*)\]/g, (_, inner) => ((inner.match(/\{\w+\}/g) || []).every(part => values[part.slice(1, -1)]) ? inner : ''));
	return ZU.trimInternal(fill(kept));
}
```

**Write out date:** uses Zotero's `ZU.strToISO` and writes the date with the name of the month. A date with only year and month gives “May 2005”, only the year gives “2005”:

```js
function formatDate(date, locale) {
	let iso = ZU.strToISO(date);
	if (!iso) return date;
	let [year, month, day] = iso.split('-').map(Number);
	let months = locale == 'en'
		? ['January', …, 'December']
		: ['januar', …, 'desember'];
	if (!month) return String(year);
	if (!day) return months[month - 1] + ' ' + year;
	return locale == 'en' ? months[month - 1] + ' ' + day + ', ' + year : day + '. ' + months[month - 1] + ' ' + year;
}
```

**JSON-LD:** goes through all JSON-LD blocks, follows the path through `@graph` and lists, and returns the values in the first block that has any, separated by `; `:

```js
function getJSONLD(doc, path) {
	for (let script of doc.querySelectorAll('script[type="application/ld+json"]')) {
		let data;
		try {
			data = JSON.parse(script.textContent);
		}
		catch (e) {
			continue;
		}
		let nodes = [].concat(data['@graph'] || data);
		for (let key of path.split('.')) {
			nodes = nodes.flatMap(node => (node && typeof node == 'object' ? [].concat(node[key] ?? []) : []));
		}
		let values = nodes.filter(v => typeof v == 'string' || typeof v == 'number').map(v => ZU.trimInternal(String(v))).filter(Boolean);
		if (values.length) return values.join('; ');
	}
	return '';
}
```

**Tables** are at the top of the file, one per name. The name is written in capital letters and `_` (allowed for constants by the `camelcase` rule). Keys only have quotes when they need them. If a value occurs several times, only the first one is included:

```js
var DOMSTOLER = {
	hr: 'Norges Høyesterett',
	lb: 'Borgarting lagmannsrett',
	'x-y': 'Example with a hyphen'
};
```

Two tables with the same name and different contents get `_2`, `_3` etc.; identical tables are shared.

## 11. The embedded settings block

When *Embed settings in the file* is on, the settings are added as a comment between the code and the test cases:

```
/** BEGIN TRANSLATOR GENERATOR SPEC **
{
	"generator": "zotero-translator-generator",
	"version": 1,
	"codeHash": "1b329a88",
	"spec": { … }
}
** END TRANSLATOR GENERATOR SPEC **/
```

| Key | Contents |
|---|---|
| `generator` | Always `"zotero-translator-generator"`. |
| `version` | Format version of the block (now `1`). |
| `codeHash` | Checksum (FNV-1a, 32 bits) of the code after the licence block, with line breaks normalised. Used to find out whether the code was changed by hand after it was generated. |
| `spec` | All settings in the panel, see the table below. |

The contents of `spec` (format version 3, from version 0.5.0 of the extension):

| Key | Contents |
|---|---|
| `version` | Format version of the settings (`3`). Files with version `1` (0.1–0.2 of the extension) and `2` (0.3–0.4) are migrated automatically when opened. |
| `meta` | `translatorID`, `label`, `creator`, `target`, `priority`. |
| `itemType` | The item type, or the default type with type rules. |
| `typeRules` | List of rules: `id`, `name`, `itemType`, `condition` (`kind` = `url` with `pattern`, `exists` with `selector`, or `value` with `source` and `pattern`). |
| `ruleFallback` | `default` (pages without a match get `itemType`) or `none` (not detected). |
| `useEM` | Whether Embedded Metadata is used. |
| `detection` | `urlPattern` and `selector`. |
| `fields` | List of fields: `id`, `field`, `source`, `fallbacks` (list of sources), `transforms`, `rules` (rule IDs; empty = all) and optionally `condition` (`source`, `pattern`, `negate`). A source has `kind` = `selector` (with `selector`, `attribute` and optionally `all`, `join`, `exclude`), `label` (with `label`), `constant` (with `value`), `url`, `template` (with `template` and `parts`) or `jsonld` (with `path`). Clean-ups have `kind` and their settings, e.g. `pattern`, `replacement`, `value`, `entries` or `locale`. |
| `creators` | List of rows of people: `id`, `creatorType`, `from` (`elements` or `value`), `selector`, `attribute`, `value` (the source when `from` is `value`), `split`, `transforms`, `nameFormat` (`firstLast`, `lastFirst` or `single`), `rules`. |
| `tags` | `from`, `selector`, `attribute`, `value`, `split`, `transforms`. |
| `notes` | List of notes: `id`, `title`, `source`, `fallbacks`, `transforms`, `rules`. |
| `attachments` | `snapshot` (true/false) and `files`: list with `id`, `selector`, `attribute`, `all`, `urlFilter`, `kind` (`pdf`, `word`, `excel`, `powerpoint`, `epub`, `html`, `other`, `link`), `titleFrom` (`text` or `fixed`), `title`, `rules`. |
| `multiple` | `enabled` and `rowSelector`. |
| `testUrls` | Addresses used as example pages. |

The block is an ordinary JavaScript comment and does not affect how Zotero runs the translator. The character sequence `*/` in settings is written as `*\/`, so that the comment does not end too early. JSON reads this back as `*/`.

When the file is opened again, the header is read anew and takes precedence over `meta` in the block. If you change the name or target in Scaffold, the new value therefore applies.

The block should not be included in files submitted to zotero/translators.

## 12. The test cases

The test cases are written between the fixed markers that Zotero and Scaffold read:

```js
/** BEGIN TEST CASES **/
var testCases = [
	{
		"type": "web",
		"url": "https://www.example.no/rapporter/veileder-om-autisme",
		"items": [
			{
				"itemType": "report",
				"title": "Veileder om autisme",
				"creators": [ … ],
				"date": "2024-03-12",
				…
				"attachments": [ … ],
				"tags": [ … ],
				"notes": [],
				"seeAlso": []
			}
		]
	},
	{
		"type": "web",
		"url": "https://www.example.no/rapporter",
		"items": "multiple"
	}
]
/** END TEST CASES **/
```

- **Single pages** get the result from the preview as the expected item. In Edge and Chrome this is the result from Zotero's engine, cleaned with Zotero's own `sanitizeItem` from the test runner (the same as Scaffold saves). **List pages** get `"items": "multiple"`.
- Tests with **Wait for scripts** get `"defer": true`.
- The fields are sorted as zotero/translators' tools do it: first `itemType`, title fields, `creators` and date fields, then the other fields alphabetically, and finally `attachments`, `tags`, `notes` and `seeAlso`.
- Attachments are written with `title`, `mimeType` and possibly `snapshot: false`; tags as `{ "tag": "…" }`; people with `firstName`, `lastName` and `creatorType` (or `fieldMode: 1`).
- `libraryCatalog` is included (the translator's name, except for Web Page), because Zotero adds it. The same goes for `shortTitle` when Zotero makes it from the title. `accessDate` is not included.
- Tests from a file that was opened are written out unchanged unless they are updated in the panel.
