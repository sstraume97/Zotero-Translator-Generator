# Support and roadmap

**English** · [Norsk](nb/stotte-og-veikart.md)

This document shows which parts of Zotero's translator system the extension covers (version 0.7.0), how well three real translators can be recreated, and what should be developed next. The Zotero system itself is described in [Zotero's translators: what is supported](zotero-translators.md).

**Key:** ✅ supported · 🟡 partly supported · ❌ not supported · 🔒 kept unchanged, but cannot be edited in the panel.

The tables show what can be set in the panel. Everything else in a web translator can be written in the code editor (0.6.0), and is run in the preview and the tests in Edge and Chrome.

## 1. Overview of the support

### Translator types

| Zotero | The extension |
|---|---|
| Web translators | ✅ |
| Import, export and search translators | ❌ Can be opened (with a warning) and get an updated header, but not be made or edited. Outside the scope of the extension. |

### The header

| Zotero | The extension |
|---|---|
| `translatorID`, `label`, `creator`, `target`, `priority` | ✅ Edited in the panel |
| `lastUpdated` | ✅ Set automatically each time the code is generated |
| `minVersion`, `maxVersion`, `inRepository`, `browserSupport`, `translatorType` | 🟡 Fixed values in generated code; 🔒 when imported |
| `configOptions`, `displayOptions` | 🔒 (only used by import/export) |
| Licence block (AGPL) | ✅ |

### Detection and list pages

| Zotero | The extension |
|---|---|
| `target` | ✅ Checked against the page you are on |
| `detectWeb` with a URL condition and/or an element that must exist | ✅ |
| Different item types per page | ✅ Type rules (0.3.0): URL, element or value on the page, with a default type or “not detected” |
| `'multiple'`, `getSearchResults`, `Zotero.selectItems`, `requestDocument` | ✅ Result links with a fixed selector |
| List pages where the results are not links, or where IDs must come from an API | ❌ |
| `Zotero.monitorDOMChanges` (pages built with JavaScript) | ❌ |
| Other detection conditions (e.g. text in an element) | 🟡 Possible with a type rule of the kind “value matches”, not in the general detection |

### Fields

| Zotero | The extension |
|---|---|
| All item types and fields in Zotero's schema | ✅ With English and Norwegian names |
| Base fields and type-specific fields (`publisher` ↔ `institution`) | ✅ Translated automatically per type |
| Text or attribute from an element | ✅ `href`/`src` are made into complete addresses |
| Meta tags | ✅ |
| Value next to a label in a fact box (`dt`/`dd`, `th`/`td`, “Date: …”) | ✅ (0.3.0) |
| All matches joined with a separator | ✅ (0.3.0) |
| Removing child elements before the text is read | ✅ (0.3.0) |
| Fallback sources (“if empty, use …”) | ✅ (0.3.0) |
| Fixed values, the address of the page | ✅ |
| Fields only for certain document types | ✅ (0.3.0) |
| Clean-up: regex, replace, date, DOI, ISBN, ISSN, Title Case, prefix, suffix | ✅ |
| `text(doc, sel, index)` (nth match) | 🟡 With a selector with `:nth-of-type`, not by index |
| Putting several values together in one field (“Lov {dato} nr. {nr} {tittel}”) | ✅ Template with optional parts (0.5.0) |
| Lookup table (code → name, e.g. `hr` → “Norges Høyesterett”) | ✅ *Look up in table* (0.5.0) |
| Date formatting (ISO → “May 20, 2005”) | ✅ *Write out date*, Norwegian and English (0.5.0) |
| Conditions on values within a type (set the field only if …) | ✅ *Only when…* (0.5.0) |
| JSON-LD as a direct source | ✅ Path with `@graph` and lists (0.5.0) |
| XPath | 🟡 Read when the expression has an exact CSS equivalent (0.6.0); discouraged by Zotero |
| Values from an API (`requestJSON`) or export formats (RIS/BibTeX) | ❌ |
| `extra` with `Key: value` lines | 🟡 As an ordinary text field with a prefix |

### People, tags, notes

| Zotero | The extension |
|---|---|
| People from elements, with a role | ✅ |
| From an attribute/meta tag | ✅ (0.3.0) |
| Splitting one text on a separator | ✅ |
| “First Last”, “Last, First”, organisation (`fieldMode: 1`) | ✅ |
| People only for certain document types | ✅ (0.3.0) |
| People from a label, from a regex in another text, or with clean-up (removing titles such as “Judge”) | ✅ *From: One value* and *Clean-up of each name* (0.5.0) |
| Tags from elements or attributes, with splitting | ✅ (0.3.0: attribute and splitting) |
| Tags from one value and clean-up of tags | ✅ (0.5.0) |
| Notes (`item.notes`) | ✅ Text with a heading and line breaks (0.5.0); notes with other HTML structure: ❌ |
| `seeAlso` | ❌ |

### Attachments

| Zotero | The extension |
|---|---|
| Snapshot with `document: doc` | ✅ |
| Several files, all or the first match, address filter, file types (PDF, Word, Excel, PowerPoint, EPUB, HTML, other), titles from link text, removal of duplicates | ✅ (0.3.0) |
| Link only (`snapshot: false`) | ✅ (0.3.0) |
| Address from a meta tag or another attribute, relative address | ✅ (0.3.0) |
| Attachments per document type | ✅ (0.3.0) |
| Own title for the snapshot | ❌ (the convention is “Snapshot”) |
| `proxy: false`, custom MIME type | ❌ |

### Other translators and HTTP

| Zotero | The extension |
|---|---|
| Embedded Metadata as a base, overridden in `itemDone` | ✅ And shown in the preview (0.4.0, Edge/Chrome) |
| DOI lookup, RIS/BibTeX import, other translators | ❌ Not made; run in the preview when a translator you have opened uses them (0.4.0) |
| `request*` to an API | ❌ |

### Test cases and quality

| Zotero | The extension |
|---|---|
| Running the translator as Zotero does (preview) | ✅ Zotero's engine (zotero/translate) in Edge/Chrome (0.4.0); 🟡 approximate in Firefox |
| Web test cases for single pages and list pages | ✅ Made from the preview |
| Exact expected result (like Scaffold/`create-test`) | ✅ The result from the engine, cleaned with Zotero's `sanitizeItem` (0.4.0, Edge/Chrome) |
| `defer` | ✅ *Wait for scripts*: the page is loaded in a background tab (0.4.0) |
| Running the tests, with diff and update | ✅ *Run all tests*, with Zotero's own comparison (0.4.0, Edge/Chrome) |
| Checking selectors on all test pages | ✅ The selector table (0.4.0) |
| Generated code that passes zotero/translators' ESLint setup | ✅ The examples are checked in CI (0.4.0) |

### Editing existing translators

| Zotero | The extension |
|---|---|
| Opening from a file, from Zotero on the computer, from GitHub | ✅ |
| Reopening your own files exactly | ✅ Embedded settings, migrated from older formats |
| Recognising generated code without embedded settings | ✅ Including type rules and attachment loops |
| Recognising hand-written translators | 🟡 Common patterns, also through variables and simple helper functions (0.6.0). See the [analysis](analysis-of-zotero-translators.md) |
| Changing the parts that are recognised without touching the rest | ✅ (0.6.0) |
| Editing the code, with syntax checking | ✅ (0.6.0) |
| Explaining, analysing and fixing code | ✅ With Claude Code on your own computer (0.6.0) |
| Preview and test runs of the original code | ✅ With Zotero's engine, including helper functions (0.4.0, Edge/Chrome) |

## 2. Three examples: Regjeringen.no, Stortinget and Lovdata

The translators for Regjeringen.no (the Norwegian government), Stortinget (the Norwegian parliament) and Lovdata (Norwegian law) (Sondre Bogen-Straume, 2026) are written by hand and use several document types and several attachments. They were the starting point for 0.3.0 (several types and attachments) and 0.5.0 (templates, tables, people with clean-up, notes). Setups that recreate them are in [`examples/`](../examples/) and can be opened in the extension. They have been tested on test pages with the same structure and on the real websites (September 2026).

### Regjeringen.no

| Part of the translator | The extension (0.5.0) |
|---|---|
| Item type from `DC.Type` through a table (NOU/proposition/report to parliament → book, circulars etc. → statute, guidelines etc. → document, otherwise web page) | ✅ Five type rules with “value matches” and the default type Web Page |
| Fallback classification from the address and `h1` | ✅ Possible with more rules (URL or value from `h1`) |
| Title from `DC.Title` with “ - ” replaced, fallback `og:title` | ✅ |
| `shortTitle`, `series`, `seriesNumber` only for certain types | ✅ `shortTitle` only when `DC.Title` has a subtitle, with *Only when…* (0.5.0) |
| `code`/`type` from `DC.Type` | ✅ |
| `publisher` from `DC.Creator`, but not the value “regjeringen.no” | ✅ Clean-up that removes the value |
| The ministry as institutional author for statutes | ✅ |
| The name of the committee, taken from the description with a regex, as author | ✅ Person from one value with *Extract (regex)* (0.5.0) |
| Tags from comma-separated `DC.Subject` | ✅ |
| First PDF, all appendices for NOU, first Word and EPUB, titles from link text | ✅ 11 files on NOU 2026: 6, as in the translator's test case |
| Snapshot with the title “Regjeringen.no – nettside” | 🟡 The snapshot is saved as “Snapshot” |

### Stortinget

| Part of the translator | The extension (0.5.0) |
|---|---|
| Type from the address (recommendations and comments on bills → bill, legislative decisions → statute), otherwise not detected | ✅ |
| Reference “Innst. 452 S (2025–2026)” from `TITLE` with an en dash | ✅ Replace |
| Session from `MA.Session` when `TITLE` lacks it | ✅ Possible with a template or fallback source (0.5.0); the example takes `session` from `TITLE` |
| `legislativeBody` depending on Stortinget/Odelstinget | ✅ With rules of its own |
| `url` from `DC.Identifier`, fallback the address of the page | ✅ |
| Committee as institutional author, tags from repeated `DC.Subject` | ✅ |
| Main PDF from `MA.Pdf-url` and other PDFs without duplicates | ✅ (note: `MA.Pdf-url` no longer exists on stortinget.no; the PDF is found by the link rule) |
| Title “Vedlegg (PDF)” when the address contains “-vedlegg” | ✅ An attachment row of its own with a filter |
| The related case from the box below the heading “Tilhører sak”, in `extra` | 🟡 Possible with a label if the structure fits, otherwise ❌ |

### Lovdata

| Part of the translator | The extension (0.5.0) |
|---|---|
| Type from the address (act/regulation → statute, decision → case, otherwise web page) | ✅ |
| Values from the fact box (`Dato`, `Korttittel`, `Departement`) | ✅ Label source, also the ministry as author (0.5.0) |
| Title from `og:title`, fallback `<title>` without “ - Lovdata” | ✅ (`og:title` no longer exists on lovdata.no) |
| Full title “Lov 20. mai 2005 nr. 28 om straff (straffeloven)” | ✅ Template, table and *Write out date* (0.5.0); gives the same title on lovdata.no |
| Summary without “Sist endret” and “Les mer” | ✅ Ignore elements |
| History from all amendment paragraphs in `extra` | ✅ All matches + prefix |
| Court from the code in the address through a table | ✅ *Look up in table* (0.5.0) |
| Case number from the address | ✅ Page URL + regex |
| Tags from the text before the first link, split on full stops | ✅ One value with *Ignore elements* `a` (0.5.0) |
| Parties as institutional `counsel` | ✅ |
| Judges from free text with titles | ✅ *Split on* comma and “og”, and *Clean-up of each name* (0.5.0). Gives five correct names for HR-2021-2580-A, where the hand-written `parseJudges` gives one. |
| References as a note | ✅ Note with one reference per line (0.5.0) |

**In total (0.5.0):** All three translators can in practice be recreated with the extension. What remains are small details: an own title for the snapshot (Regjeringen.no) and the related case from a box without a fixed structure (Stortinget). The Lovdata example has been checked against lovdata.no with Zotero's engine, for the Penal Code and for HR-2021-2580-A.

**About the hand-written files:** All three are edited as code because they decide the item type in code and use their own helper functions. From 0.6.0, simple helper functions such as `getMeta()` are followed, so fields that use them can be changed in the panel. The hand-written Stortinget translator shows nine fields and the committee as author; the rest, such as the reference and the attachments, is custom code.

**Test run (0.4.0).** From 0.4.0, the hand-written files are run in the preview and the tests with Zotero's engine. Their tests were run against the real websites on 23 September 2026:

| Translator | Result |
|---|---|
| Regjeringen.no (NOU 2026: 6, Prop. 108 L) | ✅ Both tests pass |
| Stortinget (recommendation, legislative decision) | ✗ The result differs in one attachment title: the test expects “Fulltekst (PDF)”, the translator now gives “PDF”. The PDF is found. |
| Lovdata (the Penal Code) | ✗ The result differs in the summary: lovdata.no has added a comma (“… trådte i kraft, var …”) |

The differences come from changes on the websites and can be accepted with **Use the new result**.

## 3. Roadmap

The priorities are based on what the examples above lack, and on what gives the most quality for translators to be submitted to zotero/translators.

### 0.4.0: Accuracy and testing (released)

| Item | Status |
|---|---|
| Running the translator with Zotero's own engine ([zotero/translate](https://github.com/zotero/translate) and [zotero/utilities](https://github.com/zotero/utilities)) in the preview | ✅ In Edge and Chrome, in a sandbox page. Firefox has no sandbox pages and still uses the approximate preview. |
| Test cases with exact results | ✅ |
| “Run all tests” in the panel | ✅ With Zotero's comparison, diff and *Use the new result*, and `defer` through a background tab |
| Robustness check: number of matches for each selector on all test pages | ✅ The selector table after a test run |
| Lint in CI against zotero/translators' ESLint setup for the examples | ✅ The job `lint-examples` and `npm run lint-examples` |

### 0.5.0: Expressiveness (released)

| Item | Status |
|---|---|
| Putting values together with a template | ✅ `{name}` and optional parts in `[ … ]`; each part with its own source and clean-up |
| Lookup table as clean-up | ✅ *Look up in table*, with the table as a constant at the top of the code |
| Date formatting (Norwegian/English) | ✅ *Write out date* |
| Clean-up and regex sources for people and tags | ✅ *Clean-up of each name* and *From: One value* |
| People from a label | ✅ With *One value* |
| Notes from an element or label | ✅ The *Notes* section |
| Conditional fields (only if a value matches) | ✅ *Only when…* |
| JSON-LD (schema.org) as a source | ✅ With suggested paths from the page |

### 0.6.0: Editing hand-written translators (released)

| Item | Status |
|---|---|
| Wider recognition, based on an [analysis of zotero/translators](analysis-of-zotero-translators.md) | ✅ Fields in the collection: 975 → 1503 |
| Recognising simple helper functions by following the function call | ✅ |
| Partial editing: the panel only changes what it understands | ✅ |
| Custom code is shown and can be edited in the panel | ✅ Code editor, and a list in each section |
| Claude Code explains, analyses and fixes code | ✅ Through a small program on your own computer |

### 0.7.0: Public release (released)

| Item | Status |
|---|---|
| The panel and the documentation in English and Norwegian, with a language choice | ✅ |
| Finished packages under Releases, built automatically | ✅ |

### Next

The analysis points to these as the most common remaining obstacles:

- Several conditions and several item types in `detectWeb` (571 of 708 files).
- People and attachments added by the translator's own helper functions.
- `switch` and chains of `if` that choose the item type, shown as type rules.

### Later

- Sources from an API (`requestJSON`) with help from network capture, in line with the skill `capture-api`.
- Import from export formats on the page (RIS/BibTeX link) and DOI lookup.
- `Zotero.monitorDOMChanges` for pages built with JavaScript.
- Zotero's engine in Firefox, e.g. in a tab of its own with the content of the page, or in Zotero desktop through the connector server.
- Export ready for a pull request to zotero/translators (without the settings block, with a checklist based on `verify-translator`).
- Publishing in the Chrome Web Store, Microsoft Edge Add-ons and addons.mozilla.org (see the [Developer guide](development.md#the-browser-stores)).
- Synchronising projects between computers.
