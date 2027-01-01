# Analysis of zotero/translators

**English** · [Norsk](nb/analyse-zotero-translators.md)

What logic do hand-written translators use, and what should the extension be able to read? This document sums up a review of all web translators in [zotero/translators](https://github.com/zotero/translators) (commit `7c0e263`, 25 December 2026), done before the work on 0.6.0. The findings decided which patterns were added to the importer.

## The material

The collection has 708 translators that can be used on web pages. All of them could be parsed as JavaScript. 698 are pure web translators; the others combine web with search or export.

## What the translators use

| Technique | Files |
|---|---|
| `Zotero.selectItems` (list pages) | 639 |
| `getSearchResults` | 483 |
| `text()` / `attr()` | 463 |
| `processDocuments` | 440 |
| `querySelector` / `querySelectorAll` | 412 |
| `.match(…)` | 382 |
| XPath | 371 |
| `new Zotero.Item(…)` | 352 |
| `item.itemType = …` | 221 |
| Embedded Metadata | 189 |
| `ZU.strToISO` | 168 |
| `ZU.doGet` / `ZU.doPost` | 160 |
| `async function doWeb` | 156 |
| `requestText` / `requestJSON` / `requestDocument` | 146 |
| `JSON.parse` | 111 |
| `switch` | 91 |
| RIS | 83 |
| `Zotero.monitorDOMChanges` | 61 |
| JSON-LD | 58 |
| Another variable name than `item` | 42 |
| BibTeX | 40 |
| DOI/search translator | 21 |

One file can use several techniques.

## What this meant for the extension

Most translators mix values read straight from the page with logic that no setting can show. Requiring the *whole* file to be recognised would therefore have helped few. Two things gave the most:

1. **Partial editing.** The panel only changes the parts it understands, and the rest stays as custom code.
2. **Wider recognition** of what recurs: values through variables and simple helper functions, `match()` stored in a variable, `ZU.xpath`/`ZU.xpathText` with an exact CSS equivalent, text put together from several parts, `JSON.parse` of JSON-LD, loops with an index and `forEach`, and values set in `if` branches (the condition is shown with the field).

| Result for the 708 files | 0.5.0 | 0.6.0 |
|---|---|---|
| Recognised completely | 3 | 12 |
| With at least one field, person or attachment | 410 | 466 |
| Fields | 975 | 1503 |
| Rows of people | 41 | 75 |
| Attachment rows | 40 | 48 |
| With at least one part that can be changed from the panel | – | 631 |
| Where the panel can safely add new fields | – | 577 |

In 3028 field assignments, the value is still custom code.

## What still must be done in code

| Reason | Files |
|---|---|
| Detection logic (`detectWeb`) with several conditions | 571 |
| Field values from API responses, calculations and the like | 529 |
| Creator logic | 329 |
| HTTP requests | 312 |
| Own helper functions | 309 |
| XPath without a CSS equivalent, or used for something other than a value | 288 |
| Attachment logic | 248 |
| Several item types | 245 |
| Settings under conditions | 207 |
| Import and search translators | 207 |

These parts can be edited in the [code editor](editing-existing.md#5-two-ways-to-save), and explained or fixed with [Claude Code](editing-existing.md#7-claude-code).

## Verification

`tests/corpus.test.ts` runs the importer and the partial editing on all the files:

- None of the files throws an exception.
- A change that changes nothing gives exactly the same code, character by character.
- 1589 trial changes were made in the code and read back. 1588 gave exactly the setting that was put in. The last case (`Habr.js`, a field set in both branches of an `if … else`) gives valid code, but is read back slightly differently.

The test checks the code, not what the translators save on the real websites. It requires a clone of the collection:

```bash
git clone --depth 1 https://github.com/zotero/translators ../translators
ZOTERO_TRANSLATORS=../translators npx vitest run tests/corpus.test.ts
```

With `CORPUS_REPORT=<file>`, the numbers above are written to a JSON file.
