# Developer guide

**English** · [Norsk](nb/utvikling.md)

This document describes how the extension is built, and how it is developed further and tested. How to submit changes is described in [Contributing](../CONTRIBUTING.md).

## Contents

1. [Technology](#1-technology)
2. [Getting started](#2-getting-started)
3. [Architecture](#3-architecture)
4. [Modules](#4-modules)
5. [The data model](#5-the-data-model)
6. [Messages between panel and page](#6-messages-between-panel-and-page)
7. [Storage](#7-storage)
8. [Zotero and GitHub](#8-zotero-and-github)
9. [Tests](#9-tests)
10. [Scripts](#10-scripts)
11. [Building and publishing](#11-building-and-publishing)
12. [Versions and releases](#12-versions-and-releases)
13. [Recipes for common changes](#13-recipes-for-common-changes)
14. [Conventions](#14-conventions)
15. [Licence and third-party content](#15-licence-and-third-party-content)

---

## 1. Technology

| Part | Choice | Note |
|---|---|---|
| Extension framework | [WXT](https://wxt.dev) 0.21 | Builds Chrome, Edge and Firefox (Manifest V3) from the same code. Translates `sidepanel` to `side_panel` (Chromium) and `sidebar_action` (Firefox). |
| Build tool | Vite 8 (through WXT) | JSX is transformed by oxc according to the settings in `tsconfig.json`. |
| Language | TypeScript 5.9 | `noUncheckedIndexedAccess` is off. |
| User interface | [Preact](https://preactjs.com) 10 | No state library; the state is in `App.tsx`. |
| JavaScript parser | [acorn](https://github.com/acornjs/acorn) and acorn-walk | Used by the importer. |
| Code editor | [CodeMirror](https://codemirror.net) 6 | The editor and the comparison of suggestions (`@codemirror/merge`). |
| Tests | [Vitest](https://vitest.dev) 5 and [happy-dom](https://github.com/capricorn86/happy-dom) | happy-dom provides a DOM in Node. |

## 2. Getting started

Requires [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
npm install          # also runs "wxt prepare", which generates .wxt/ with types
npm run dev          # Chrome with automatic reload
npm run dev:firefox  # Firefox with automatic reload
npm test             # unit tests
npm run compile      # type check (tsc --noEmit)
```

`npm run dev` starts a separate browser profile with the extension loaded. Changes to the panel are loaded automatically; changes to the content script require the page to be reloaded.

## 3. Architecture

```mermaid
flowchart TD
  accTitle: The parts of the extension
  accDescr: The browser tab and the side panel send messages to each other. The side panel saves projects in storage.local and fetches from Zotero and GitHub.
  tab["`**Browser tab**
  content.ts
  Picker: element picker
  Highlighter: marks matches
  evaluate(): runs the spec
  metaTags(): meta tags`"]
  panel["`**Side panel**
  sidepanel/App.tsx
  Settings (TranslatorSpec)
  Preview, tests and code
  OpenDialog: open files
  store.ts: projects`"]
  storage["`**storage.local**
  Saved projects`"]
  sources["`**Zotero and GitHub**
  Zotero: 127.0.0.1:23119`"]
  tab <-->|messages| panel
  panel --> storage
  panel -->|"fetch()"| sources
```

`background.ts` opens the panel when the icon is clicked.

Shared logic is in `src/lib/` and does not depend on the browser APIs, so that it can be tested in Node:

```mermaid
flowchart TD
  accTitle: From file to settings and back
  accDescr: An existing .js file is read by translatorFile.ts and importer.ts into TranslatorSpec. From there, generator.ts and translatorFile.ts write a new .js file, and evaluate.ts makes the preview and runs the test cases.
  old["`**Existing .js file**`"] --> read["translatorFile.ts"]
  read --> importer["importer.ts"]
  importer --> spec["`**TranslatorSpec**
  model.ts`"]
  spec --> generator["generator.ts"]
  generator --> write["translatorFile.ts"]
  write --> new["`**New .js file**`"]
  spec --> evaluate["evaluate.ts"]
  evaluate --> preview["`**Preview**
  and test cases`"]
```

A central principle is that **`generator.ts` and `evaluate.ts` have the same semantics**: the generated code must give the same item as the evaluation. The tests check this by running the generated code and comparing. If one is changed, the other must be changed accordingly. `evaluate.ts` is used for matches, highlighting and values per field while the user works, and as the preview in Firefox; in Edge and Chrome, the preview itself comes from Zotero's engine.

### Zotero's engine

The preview and the test runs in Edge and Chrome use Zotero's own translation architecture, [zotero/translate](https://github.com/zotero/translate), with [zotero/utilities](https://github.com/zotero/utilities) and Zotero's schema. It runs the finished translator file, not the settings.

```mermaid
flowchart TD
  accTitle: Zotero's engine in the sandbox
  accDescr: The browser tab gives the side panel the page's HTML as it is now. The side panel sends the code, the address and the HTML to the sandbox with postMessage, and the sandbox asks the panel for web requests (http) and other translators (getTranslator).
  tab["`**Browser tab**
  content.ts`"]
  panel["`**Side panel**
  lib/engine.ts
  run() with code, url and html
  fetch() for the engine
  Translators on demand`"]
  engine["`**engine.html (sandbox)**
  engine-main.ts
  Zotero's scripts
  Translators: EM and RDF
  ItemSaver collects the items
  Test and diff from Zotero`"]
  tab -->|pageHtml| panel
  panel -->|postMessage| engine
  engine -->|"http, getTranslator"| panel
```

- **Sandbox page.** Zotero runs translator code with `eval`. In MV3 this is only allowed in pages listed under `sandbox.pages` in the manifest (`wxt.config.ts`). A sandbox page has an opaque origin (`null`): it has no extension APIs, cannot make requests to other websites and cannot load ES modules from the extension. `public/engine.html` is therefore static HTML with ordinary scripts in the same order as `example/index.html` in zotero/translate, and `engine-main.ts` is built as an ordinary script (`defineUnlistedScript`). The schema, the date formats and the included translators are in `public/engine/zotero/data.js`, because the page cannot fetch files with `fetch()`.
- **The page.** The panel asks the content script for the page's HTML (`pageHtml`, without the extension's overlay) and sends it to the engine, which reads it with `DOMParser`, adds a `<base>` for relative links and gives the document a `location` with a `Proxy`, as `Zotero.HTTP.wrapDocument` does.
- **What a user of zotero/translate must provide** (see the README there): `Zotero.HTTP.request` sends the request to the panel (`http`), which makes it with `fetch()` and the browser's cookies; `processDocuments` and `wrapDocument` build on it. Translator lookup (`setTranslatorProvider`) gives Embedded Metadata and RDF from `data.js`, and otherwise asks the panel (`getTranslator`), which tries Zotero on the computer and then `www.zotero.org/repo/code/<id>`. `ItemSaver.saveItems` returns copies of the items.
- **Running.** As `HTTPWebTranslationEnvironment` in Zotero's test runner: `setTranslator`, `getTranslators(false, true)` (runs `detectWeb`), then `translate()`. `selectItems` chooses nothing in the preview (the results are shown) and the first three in tests. The runs go one at a time, with a time limit.
- **Comparison.** `Test`, `sanitizeItem`, `deepEqual` and `diff` are Zotero's own (`testTranslators/test.mjs` and `diff.mjs`, copied to `src/vendor/zotero/`). `compare()` in `engine-main.ts` follows `TranslatorTester#_translateWeb` and `#runTest`.
- **Firefox** does not have `sandbox.pages`, and MV3 does not allow `eval` in other extension pages. The engine is left out of the Firefox build (the `build:publicAssets` hook and `exclude` in `engine-main.ts`), and `Engine.ready` answers `available: false` at once. The panel then uses `evaluate()`.

## 4. Modules

### `src/lib/model.ts`

The data model (see [chapter 5](#5-the-data-model)) and small helper functions.

| Export | Description |
|---|---|
| `TranslatorSpec` and its parts | All settings. |
| `EM_TRANSLATOR_ID` | The ID of Embedded Metadata. |
| `FILE_KINDS` | MIME type, standard title and file extension per attachment type. |
| `DEFAULT_VARIANT` | The key `default` for the default type. |
| `newSpec(pageUrl?, creator?)` | New, empty setup. Name from the domain, target from `targetFromUrl`, new UUID. |
| `newFileAttachment(partial?)` | New attachment row with default values. |
| `migrateSpec(spec)` | Converts a setup in any older format to the current format. Idempotent. Used when projects are loaded and when embedded settings are imported. |
| `variantKeys(rules)` | Readable, unique keys for the rules in generated code (`nou`, `rundskriv`, `avgjorelse`). |
| `targetFromUrl(url)` | `^https?://(www\.)?domain/`, with the port if the address has one. |
| `labelFromUrl(url)` | The domain without `www.`. |
| `escapeRegex(s)` | Escapes regex metacharacters (not `/`). |
| `uid()`, `uuid()` | Short row ID / UUID v4. |

### `src/lib/generator.ts`

Makes the source code.

| Export | Description |
|---|---|
| `generateTranslator(spec, { tests?, now? })` | The whole file without the settings block. |
| `variantsOf(spec)`, `appliesTo(rules, variant)` | The variants (one per type rule, plus the default type) and whether a setting applies to a variant. Also used by `evaluate.ts` and the panel. |
| `fieldLines(mapping, guard)` | The lines of code for one field (with fallback sources and clean-ups). `guard = true` gives `if (x) item.f = x;` (EM mode). |
| `creatorLines`, `tagLines`, `fileLines` | The loops for one row of people, the tags and one attachment row. |
| `sourceExpr(source)` | The expression for a source. |
| `LABEL_HELPER`, `TEXT_WITHOUT_HELPER`, `usesLabelSource`, `usesTextWithout` | The helper functions `getValueByLabel` and `getTextWithout`, and whether they are needed. |
| `invalidPatterns(spec)` | All regex patterns that cannot be parsed. |
| `isValidRegex`, `isAtomic(expr)` | Helpers for patterns and parentheses. |
| `header(spec, lastUpdated)` | The header object. |
| `testCasesBlock(tests)`, `normalizeTestItem(item)` | The test block, with the order of fields as in zotero/translators. |
| `formatZoteroDate(date?)` | `YYYY-MM-DD HH:MM:SS` in UTC. |
| `fileName(spec)` | File name with illegal characters replaced. |
| `q(s)`, `re(pattern, flags?)` | String and regex literals with escaping. An invalid pattern becomes `new RegExp('…')`, so that generating never throws an exception. |

Within `scrape`, the code is built by an internal `Body`, which wraps lines in `if (variant …)` blocks and merges consecutive lines with the same condition. For each field, the field name is looked up per variant with `resolveField`; variants with the same name share a block, and the first mapping of a field per variant wins.

### `src/lib/translatorFile.ts`

Reading and writing whole files.

| Export | Description |
|---|---|
| `parseTranslatorFile(raw)` | Splits a file into `header`, `code`, `testCases` and `embedded` (the settings block, removed from `code`). The header is found with the same regex as in zotero/translators' tools. |
| `buildGeneratedFile(spec, { embedSpec, ...GenerateOptions })` | Generated file, optionally with a settings block and checksum. |
| `buildPreservedFile(original, spec, tests, now?)` | The mode *Edit the code*: new header and new tests around the code. |
| `codeWasEdited(parsed)` | Compares the checksum in the block with the code. |
| `codeBody(code)`, `hash(s)` | The code after the licence block, normalised; FNV-1a. |

### `src/lib/importer.ts`

| Export | Description |
|---|---|
| `importTranslator(raw, { fromCode? })` | Returns `{ spec, parsed, origin, warnings, complete, code }`. `code` tells where in the code each setting is (see `codeLinks.ts`). With `fromCode`, embedded settings are ignored. `origin` is `'embedded'` or `'parsed'`; `complete` is true when nothing was lost. Embedded settings are migrated with `migrateSpec`. |
| `parseValue(node, vars)` | Recognises a value expression (AST node) as a source, fallback sources and clean-ups. |

The analysis works like this:

1. Top-level functions are collected. `var ITEM_TYPES = {…}` together with `getVariant` gives type rules (`analyzeVariants`); other top-level code gives a warning.
2. `detectWeb`, `getSearchResults` and (without type rules) the item type are analysed.
3. In every other function, local variables and the name of the item in `itemDone` handlers are collected. Then assignments and `push` calls are recognised with their ancestors (`acorn-walk.ancestor`), so that enclosing loops and `if (variant …)` blocks can be read.
4. Variables are looked up **lexically** (`scopeVars`): declarations and `x = f(x)` chains in the enclosing blocks up to the statement that uses them. This is necessary because generated code reuses names such as `fileURL`, `date` and `title` in several blocks.

Warnings have the form `key` or `key:detail` and are translated in `i18n.ts` (`describeWarnings`). The full list of patterns is in [Editing existing translators](editing-existing.md#6-what-is-recognised-in-hand-written-code).

### `src/lib/codeLinks.ts`, `src/lib/codeProject.ts` and `src/lib/xpath.ts`

Partial editing of code that was not made by the generator.

| Export | Description |
|---|---|
| `CodeInfo` | `links`: which range in the code each setting is in. `blocks`: custom code. `types`: the item types the code can choose. `locked`: settings the panel cannot change. `insert`: where new statements can be inserted. |
| `applySpecToCode(code, info, prev, next)` | Writes the difference between two sets of settings into the code. Only linked ranges are rewritten. Changes that are not safe are refused with a reason (`Refusal`), and the result must be parseable as JavaScript. |
| `openCode`, `readCode`, `codeFromSettings`, `changeSettings` | The transitions for `CodeState`: open a file, read changed code, start on generated code, and change from the panel. |
| `xpathToSelector(xpath)` | The CSS selector that matches exactly the same elements, or `null`. |

The rule is that the panel should say no rather than guess. A pattern the importer recognises must be possible to write back without anything else changing; `tests/corpus.test.ts` checks this on all of zotero/translators.

### `src/lib/claude.ts` and `public/claude-bridge.mjs`

`claude.ts` builds the question (`buildPrompt`), reads the answer (`parseAnswer`: text and SEARCH/REPLACE blocks) and applies the blocks (`applyEdits`: each block must match exactly one place). `askClaude` and `bridgeStatus` talk to the bridge.

The bridge is one file without dependencies. It is in `public/`, so it comes with the extension and can be downloaded from the panel. It needs only Node.js 20. During development: `npm run claude-bridge`.

| Call | Answer |
|---|---|
| `GET /status` | `{ name, protocol, claude }`; `claude` is the version, or `null` when Claude Code is not found |
| `POST /ask` with `{ prompt, model }` | NDJSON: `{ type: 'text', text }` …, and finally `{ type: 'done' }` or `{ type: 'error', code, message }` |

Security builds on these rules, which are covered by `tests/claude.test.ts`:

- The bridge only listens on `127.0.0.1` and requires the pairing code (`Authorization: Bearer`). `Origin` from websites and unknown `Host` values are refused.
- Claude Code is run with `--tools ""`, `--strict-mcp-config` and `--safe-mode` in an empty, temporary folder. The question is sent on stdin, never as an argument.
- Content from the page and the file is data: it is put in its own tags, and closing tags in the content are neutralised. An answer changes nothing until the user accepts it.

If `PROTOCOL` is increased in one file, it must also be increased in the other.

### `src/lib/evaluate.ts`

| Export | Description |
|---|---|
| `evaluate(spec, doc, url)` | Returns `Evaluation`: `detected`, `variant` (the name of the rule that matched, `''` for the default type, `null` without rules), `item` (in test case format), the result per field (`value`, `matches`, `inactive`, `error`), matches per row of people, number of tags, attachments per attachment row (`fileMatches`) and the list of results. |
| `pageVariant(spec, doc, url)`, `conditionMatches` | Which variant the page belongs to. |
| `readSource`, `valueByLabel`, `applyTransform`, `evaluateField`, `findFiles`, `searchResults`, `countMatches` | The parts of the evaluation. |

Runs in the content script, i.e. in the page's DOM. Invalid selectors give no matches, and invalid regex patterns in detection, type rules, address filters or *Split on* are treated as not met or not set. An invalid regex in a clean-up gives an error in the field's result (`error`), which the panel shows in red. None of the parts throw exceptions out of `evaluate`.

### `src/lib/zu.ts`

Simplified versions of `trimInternal`, `cleanAuthor`, `strToISO`, `cleanDOI`, `cleanISBN`, `cleanISSN`, `capitalizeTitle` and `htmlSpecialChars` for `evaluate.ts`. They are written from scratch. `strToISO` understands Norwegian and English month names. The engine uses Zotero's own versions.

### `src/lib/engine.ts` and `src/lib/engineProtocol.ts`

| Export | Description |
|---|---|
| `engine()` | The engine for the panel (one per panel). `ready` gives `{ available, error, versions }`. |
| `Engine#run({ code, url, html, expected? })` | Runs the translator file on the page and gives `EngineResult`: `targetMatches`, `detected`, `items` (cleaned like test cases), `selectItems`, `error`, `log` and, with `expected`, `test` (`status`, `reason`, `diff`, `updated`). Time limit 60 s. |
| `fetchPage(url)` | Fetches a test page as static HTML, with the character set from the header or `<meta charset>`. |

The messages are described in `engineProtocol.ts`; see [Zotero's engine](#zoteros-engine).

### `src/lib/robustness.ts`

| Export | Description |
|---|---|
| `selectorUses(spec)` | All selectors in the setup: type rules, detection, result links, fields with fallback sources, people, tags and attachments, with “Applies to”. |
| `pageReport(spec, uses, doc, url)` | The rule the page matches, and the number of matches per selector (`undefined` when it does not apply to the type, `null` for an invalid selector). |
| `countMatches`, `parsePage` | The parts of the check. |

### `src/lib/selector.ts`

| Export | Description |
|---|---|
| `candidates(el)` | Unique and generalised selector with the number of matches. |
| `uniqueSelector(el)` | Goes up from the element until the selector is unique; only adds `:nth-of-type` when needed; shortens at the end (`simplify`). |
| `similarSelector(el)` | The element's own description, limited by the nearest parent with a stable feature (up to six levels up). |
| `describe(el)` | Selector fragment for one element: stable `id` → stable attributes → up to two stable classes → tag. |
| `isStableClass(c)`, `isStableId(id)` | The filters for presentation classes and generated names. |
| `metaTags(doc)`, `looksLikeEMSource(tags)` | Meta tags on the page; whether they look like sources Embedded Metadata understands. |
| `jsonLdPaths(doc)` | The paths in the page's JSON-LD with an example value, by the same rules as `getJSONLD` (the suggestions in the source *JSON-LD*). |

### `src/lib/schema.ts` and `src/assets/schema.json`

A shortened extract of Zotero's schema (item types, fields, base fields, roles, and names in Norwegian and English).

| Export | Description |
|---|---|
| `itemTypes()` | Item types sorted by name in the chosen language. |
| `fieldsFor(type)`, `creatorTypesFor(type)` | Fields and roles for a type, in Zotero's order. |
| `resolveField(type, field)` | Translates between base fields and type-specific fields (`publisher` ↔ `institution`); `null` when the type does not have the field. |
| `fieldLabel`, `itemTypeLabel`, `creatorTypeLabel`, `setSchemaLocale` | Names in the chosen language. |

### `src/lib/sources.ts`

The client for Zotero and GitHub, see [chapter 8](#8-zotero-and-github).

### `src/lib/i18n.ts`

All texts in the user interface, in English (`en`) and Norwegian bokmål (`nb`). `nb` is typed against `en`, so TypeScript rejects missing keys. `t` is a proxy that looks up in the chosen language. `resolveLanguage(choice, browserLanguage)` gives the language, and `applyLanguage` in `sidepanel/language.ts` sets it for the panel and the schema, at start and when the user chooses another one.

### `src/lib/messages.ts`

Types for the messages between panel and content script.

### `src/entrypoints/`

| File | Description |
|---|---|
| `background.ts` | Chromium: `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`. Firefox: `sidebarAction.toggle()` when the icon is clicked. |
| `content.ts` | The content script. Registered for `<all_urls>`, and also injected when needed with `scripting.executeScript`. A global marker prevents double initialisation. The overlay is in a shadow root (`#ztg-overlay-host`), so that the page's CSS does not affect it. |
| `engine-main.ts` | The engine, loaded by `public/engine.html` (see [Zotero's engine](#zoteros-engine)). Not in the Firefox build. |
| `sidepanel/App.tsx` | The main component: state, tab tracking, evaluation, running the engine (500 ms after the last change), element picker and the sections Translator, Detection and Code, and the footer with the licence notice and the language choice. |
| `sidepanel/testing.tsx` | The sections Preview and Test cases: result from the engine (or `evaluate()` in Firefox), *Run all tests*, diff, *Use the new result* and the selector table. |
| `sidepanel/rules.tsx` | Item type and type rules (`ItemTypeControls`). |
| `sidepanel/mapping.tsx` | The sections Fields and People, the source editor (`SourceEditor`, also used by type rules, conditions, fallback sources and template parts), template editing (`TemplateEditor`), a source with fallback sources and clean-ups (`ChainEditor`), clean-ups (`Transforms`, with tables and date format), “From” (`ListFromSelect`), “Applies to” (`RulesChips`) and default choices for clean-ups and attributes. |
| `sidepanel/files.tsx` | The sections Tags, Notes and Attachments. |
| `sidepanel/CodeEditor.tsx` | The code editor and the comparison of a suggestion. |
| `sidepanel/custom.tsx` | The link between settings and code: `CodeContext`, line references and the lists of custom code. |
| `sidepanel/ClaudeSection.tsx`, `sidepanel/Markdown.tsx` | The Claude Code section. Answers are shown as elements, never as HTML. |
| `sidepanel/OpenDialog.tsx` | The *Open…* dialog. |
| `sidepanel/components.tsx` | `Section`, `Field`, `Count`, `SelectorInput`, `Alternatives`. |
| `sidepanel/tab.ts` | Communication with the tab: `activeTab`, `ensureContent`, `pick`, `evaluateSpec`, `pageInfo`, `pageHtml`, `highlight`, and `loadInTab` for tests with *Wait for scripts*. |
| `sidepanel/store.ts` | Project storage, with migration on loading, and the settings of the panel. |
| `sidepanel/language.ts` | Sets the language of the panel. |
| `sidepanel/style.css` | Styles with a light and a dark theme (`prefers-color-scheme`). |

## 5. The data model

```ts
interface TranslatorSpec {
  version: 3;
  meta: { translatorID; label; creator; target; priority };
  itemType: string;                       // the type, or the default type with rules
  typeRules: TypeRule[];                  // empty = one type
  ruleFallback: 'default' | 'none';
  useEM: boolean;
  detection: { urlPattern: string; selector: string };
  fields: FieldMapping[];
  creators: CreatorMapping[];
  tags: TagConfig;
  notes: NoteMapping[];
  attachments: { snapshot: boolean; files: FileAttachment[] };
  multiple: { enabled: boolean; rowSelector: string };
  testUrls: string[];
}

interface TypeRule { id; name; itemType; condition: RuleCondition }
type RuleCondition =
  | { kind: 'url'; pattern: string }
  | { kind: 'exists'; selector: string }
  | { kind: 'value'; source: ValueSource; pattern: string };   // regex with the flag i

// A source with fallback sources and clean-ups: fields, notes and parts of a template
interface ValueChain { source: ValueSource; fallbacks: ValueSource[]; transforms: Transform[] }
interface FieldMapping extends ValueChain { id; field; rules: string[]; condition?: FieldCondition }
interface FieldCondition { source: ValueSource; pattern: string; negate: boolean }  // regex with the flag i
interface NoteMapping extends ValueChain { id; title: string; rules: string[] }
interface TemplatePart extends ValueChain { name: string }    // name is a JavaScript name

type ValueSource =
  | { kind: 'selector'; selector: string; attribute: string; all?: boolean; join?: string; exclude?: string }
  | { kind: 'label'; label: string }
  | { kind: 'constant'; value: string }
  | { kind: 'url' }
  | { kind: 'template'; template: string; parts: TemplatePart[] }
  | { kind: 'jsonld'; path: string };

type Transform =
  | { kind: 'regex'; pattern } | { kind: 'replace'; pattern; replacement }
  | { kind: 'date' } | { kind: 'doi' } | { kind: 'isbn' } | { kind: 'issn' }
  | { kind: 'titleCase' } | { kind: 'prefix'; value } | { kind: 'suffix'; value }
  | { kind: 'map'; name: string; entries: [string, string][]; unmatched: 'keep' | 'empty' }
  | { kind: 'formatDate'; locale: 'nb' | 'en' };

// People and tags: from every matching element, or from one value
interface CreatorMapping {
  id; creatorType; from: 'elements' | 'value';
  selector; attribute;          // from = 'elements'
  value: ValueSource;           // from = 'value'
  split; transforms: Transform[];                // clean-ups of each name
  nameFormat: 'firstLast' | 'lastFirst' | 'single'; rules: string[];
}
interface TagConfig { from; selector; attribute; value: ValueSource; split; transforms: Transform[] }

interface FileAttachment {
  id; selector; attribute; all: boolean; urlFilter: string;
  kind: 'pdf' | 'word' | 'excel' | 'powerpoint' | 'epub' | 'html' | 'other' | 'link';
  titleFrom: 'text' | 'fixed'; title: string; rules: string[];
}
```

- `rules` contains rule IDs, and `default` for the default type. An empty list means all types.
- The source *Meta tag* in the user interface is not a type of its own, but a `selector` source with a selector that starts with `meta[` and the attribute `content`.
- **Version 1** (0.1–0.2) had `tagSelector` and `attachments.pdfSelector`, and lacked `typeRules`, `fallbacks`, `rules` and `attribute`. `migrateSpec` fills in default values and converts `pdfSelector` to an attachment row.
- **Version 2** (0.3–0.4) lacked `from`, `value` and `transforms` on people and tags, `condition` on fields, and `notes`. `migrateSpec` fills in `from: 'elements'`, empty clean-ups and an empty list of notes.
- The name of a table (`map.name`) is what the user wrote. `resolveTables()` makes the final name in the code (`tableName()`, plus `_2` etc. on collision) on a copy of the settings; the importer reads the name from the code.
- Sources that do not read anything yet (an empty selector, label, path or template) give `''` in the code. A field where no source reads anything is left out (`effectiveChain()`), both in the code and in `evaluate()`.

If the model is changed in a way that is not backwards compatible, `version` must be increased, `migrateSpec` extended, and the importer must be able to read the old form.

## 6. Messages between panel and page

The panel sends messages to the content script with `tabs.sendMessage` (`PanelToContent`):

| Message | Answer | Purpose |
|---|---|---|
| `{ type: 'ping' }` | `'pong'` | Whether the content script is running. |
| `{ type: 'pageInfo' }` | `PageInfo` | Address, title, meta tags, whether the page is suitable for EM, whether it has JSON-LD, and the paths in the JSON-LD. |
| `{ type: 'evaluate', spec }` | `Evaluation` or `{ error }` | Matches and values per field, and the preview in Firefox. |
| `{ type: 'pageHtml' }` | `PageHtml` | The address and the page's HTML as it is now (after the page's scripts have run), without the extension's overlay. Sent to the engine. |
| `{ type: 'highlight', selector }` | `true` | Marks matches with a blue frame; an empty selector removes the marks. |
| `{ type: 'pick', requestId, mode, hint }` | `true` | Starts the element picker (`mode`: `'single'` or `'similar'`). `hint` is the help text at the bottom of the page, in the language of the panel. |
| `{ type: 'cancelPick' }` | `true` | Cancels the element picker. |

The result of the element picker comes back as a separate message with `runtime.sendMessage` (`ContentToPanel`), because the user can take a long time:

| Message | Contents |
|---|---|
| `{ type: 'picked', requestId, candidates, attributes, text, tag }` | Suggested selectors, attributes that hold values, text (up to 300 characters) and tag. |
| `{ type: 'pickCancelled', requestId }` | The user pressed Esc. |

`requestId` links the answer to the right request; only one picker can be active at a time.

**Which tab.** `activeTab()` uses the active tab in the panel's own window (`currentWindow`). If that is the extension's own page (the panel opened as an ordinary tab, e.g. in tests), the most recently used active web page tab in an ordinary window is used.

**Updating.** The panel listens to `tabs.onActivated` and `tabs.onUpdated` and fetches the page information again. The evaluation runs 200 ms after each change, the engine after 500 ms. The engine is run with the translator file without test cases, so a new test case does not cause a new run.

## 7. Storage

`browser.storage.local`:

| Key | Contents |
|---|---|
| `projects` | `Record<translatorID, Project>` |
| `currentId` | The ID of the project that was last open |
| `creatorName` | The last name used in *Your name* |
| `language` | The language choice: `auto`, `en` or `nb` |
| `claudeBridge` | Pairing code, port, model and whether the page should be sent along |

```ts
interface Project {
  spec: TranslatorSpec;
  tests: TestCase[];
  code?: CodeState;                     // the code when edited directly, and as it was opened
  importInfo?: { origin; warnings; complete; source };
  output: { mode: 'generate' | 'preserve'; embedSpec: boolean };
  updatedAt: number;
}
```

Saving happens 400 ms after the last change. Updates that come after an `await` (e.g. the element picker) read the latest state from a ref (`projectRef`), so that simultaneous changes are not lost.

## 8. Zotero and GitHub

### Zotero desktop

Zotero has a local HTTP server for Zotero Connector at `http://127.0.0.1:23119`. Zotero refuses requests from browsers that lack the header `X-Zotero-Connector-API-Version`; the extension sends version 3, like Zotero Connector. All calls are `POST` with JSON.

| Endpoint | Body | Answer | Time limit |
|---|---|---|---|
| `/connector/ping` | `{}` | 200 | 1.5 s |
| `/connector/getTranslators` | `{}` or `{ url }` | List with metadata (`translatorID`, `label`, `creator`, `target`, `translatorType`, `priority`, `lastUpdated` …). With `url`: only translators that match the address. | 15 s |
| `/connector/getTranslatorCode` | `{ translatorID }` | The translator's code (JavaScript). | 15 s |

If `getTranslatorCode` returns the code without the JSON header, the extension builds the header from the metadata. Only web translators (bit 4 in `translatorType`) are shown.

### GitHub

| Address | Purpose |
|---|---|
| `https://api.github.com/repos/zotero/translators/contents/` | The list of files (one request, cached in memory as long as the panel is open). Limit: 60 unauthenticated requests an hour. |
| `https://raw.githubusercontent.com/zotero/translators/master/<file>` | The contents of a file. |

Both are covered by the host permission `<all_urls>`, and extension pages are exempt from CORS when they have the host permission.

## 9. Tests

```bash
npm test
```

| File | Covers |
|---|---|
| `tests/generator.test.ts` | Header and structure; that generated code gives the **same item as the preview**; list pages; the EM variant; escaping; chains of clean-ups and parentheses; fields mapped twice; file names. |
| `tests/importer.test.ts` | Round trip with embedded settings; `*/` in values; detection of manual edits; that **generate → import → generate gives byte-identical code** (with and without EM); hand-written patterns and warnings; new header and new tests around unchanged code; `indexOf` conditions; syntax errors. |
| `tests/partial.test.ts` | Partial editing: that only the value that is changed is rewritten; adding and removing fields, helper functions and tables; refusals; Windows line breaks; the patterns from 0.6.0; XPath. |
| `tests/claude.test.ts` | Parsing and applying suggestions, and the bridge with an imitation of Claude Code: access, errors and cancelling. |
| `tests/corpus.test.ts` | The importer and partial editing on all the web translators in zotero/translators. Skipped without `ZOTERO_TRANSLATORS=<clone>`; see the [analysis](analysis-of-zotero-translators.md#verification). |
| `tests/i18n.test.ts` | The language choice, and that both languages have the same texts. |
| `tests/docs.test.ts` | That links and anchors in the documentation work, and that every document exists in both languages. |
| `tests/selector.test.ts` | Filtering of classes; unique and generalised selectors; candidates; meta tags. |
| `tests/features.test.ts` | The features from 0.5.0: templates (including optional parts), tables (keep/empty, name collisions), date formatting, JSON-LD (`@graph`, lists, invalid JSON), conditions (also negated), people and tags from one value with clean-up, notes (escaping, several notes), sources that are not chosen yet, migration from version 2. Runs the code in the sandbox, compares with the preview and tests the round trip with and without EM on one combined setup with the test page `jsonld.html`. |
| `tests/robustness.test.ts` | The selector check: which selectors are included, matches per page, “Applies to”, invalid selectors and labels. |
| `tests/examples.test.ts` | Setups that recreate the translators for **Regjeringen.no, Stortinget and Lovdata** (type rules, several attachments, labels, all matches, ignored elements, fallback sources). Runs the code on test pages, compares with the preview, checks specific values and tests the round trip through the importer, with and without EM. With `BUILD_EXAMPLES=1`, the files in `examples/` are written anew. |
| `tests/harness.ts` | A minimal Zotero sandbox: `Zotero.Item`, `text`, `attr`, `ZU` (from `zu.ts`), `Zotero.selectItems`, `requestDocument` (from fixtures) and an imitation of Embedded Metadata. Runs generated code with `new Function` and collects saved items. |
| `tests/specs.ts` | A shared example setup for a report page, and the helpers `field()` and `sel()`. |
| `tests/exampleSpecs.ts` | The setups for Regjeringen.no, Stortinget and Lovdata, shared by `examples.test.ts` and `robustness.test.ts`. |
| `tests/fixtures/` | `report.html` (single page), `list.html` (list page), `jsonld.html` (JSON-LD with `@graph`), test pages with the same structure as regjeringen.no (NOU, circular, news), stortinget.no (recommendation) and lovdata.no (act), and `lovdata-dom.html`, a shortened extract of HR-2021-2580-A from lovdata.no (court decisions are not protected by copyright, section 14 of the Norwegian Copyright Act; the summary was written for the test). |

**Checks beyond the unit tests.** Before larger changes to the generator, it is useful to:

- run the ESLint setup in a clone of [zotero/translators](https://github.com/zotero/translators) on the examples with `npm run lint-examples -- <clone>` (in the clone: `npm ci`; the linter needs at least two commits in the history, so use `--depth 2` or more), or on another file with `npx eslint "File.js"` in the clone;
- run `tests/corpus.test.ts` on a clone of zotero/translators;
- test the extension in a real browser, e.g. with Playwright and `--load-extension` in Edge (`channel: 'msedge'`). The panel can be opened as an ordinary page (`chrome-extension://<id>/sidepanel.html`) in a window of its own; see `activeTab()` in [chapter 6](#6-messages-between-panel-and-page);
- test on the real websites: insert a setup as a project in `storage.local` through the service worker, open a real page and read the preview in the panel. This is how 0.3.0 was checked on regjeringen.no, stortinget.no and lovdata.no;
- test the engine directly: open `sidepanel.html` as a tab, make an `<iframe src="/engine.html">`, and send `{ type: 'run', id, code, url, html, expected }` with `postMessage`. Answer `http` messages with `fetch()`. This is how 0.4.0 was checked with the hand-written translators for Regjeringen.no, Stortinget and Lovdata on the real pages.

The engine is not run in the unit tests, because it needs a real browser (sandbox page, `DOMParser`, XPath). `tests/harness.ts` is still a simplified sandbox for quick testing of the generated code.

### The example files

`examples/` contains the translators from `tests/examples.test.ts` as finished files with embedded settings. They are made anew with:

```bash
BUILD_EXAMPLES=1 npx vitest run tests/examples.test.ts
```

Do this when the generator changes form, and check the files with zotero/translators' ESLint setup.

### Zotero's own tools and agent skills

zotero/translators has tools and agent skills (`.agent/skills/`) for examining pages, capturing APIs, making test cases and verifying translators. They are described in [Zotero's translators](zotero-translators.md#13-tools-and-agent-skills). The files the extension generates can be used directly with them, e.g. `node .bin/create-test.mjs "File.js" --url …` for exact test cases and `node .bin/run-tests.mjs "File.js"` for running tests.

## 10. Scripts

| Command | Description |
|---|---|
| `npm run update-schema` | Fetches `schema.json` from [zotero/zotero-schema](https://github.com/zotero/zotero-schema) and writes a shortened extract to `src/assets/schema.json`. Optionally takes a local file: `node scripts/update-schema.mjs path/to/schema.json`. The languages included are in `LOCALES` in the script. |
| `npm run update-engine` | Fetches Zotero's engine again: clones zotero/translate (with zotero/utilities) and zotero/translators, and copies the scripts to `public/engine/zotero/`, the test comparison to `src/vendor/zotero/`, and the schema (the latest from zotero/zotero-schema, English only), the date formats, Embedded Metadata and RDF to `data.js`. The commits are in `public/engine/zotero/VERSIONS.json`. Optionally takes local clones: `node scripts/update-engine.mjs <translate> <translators> [schema.json]`. If zotero/translate gets new scripts, the list `SCRIPTS` in the script and `public/engine.html` must be updated in the same order as `example/index.html`. |
| `npm run lint-examples -- <path>` | Copies the files in `examples/` into a clone of zotero/translators, runs their ESLint setup and removes the files again. |
| `node scripts/release-notes.mjs [tag]` | Writes the text of a release, from the changelog in both languages. Fails if the tag does not match the version. |
| `npm run site` | Builds the website in `_site`, see [The website](#the-website). |
| `node scripts/make-icons.mjs` | Draws the icons (16, 32, 48, 96 and 128 px) to `public/icon/`, without dependencies. |

## 11. Building and publishing

```bash
npm run build          # .output/chrome-mv3
npm run build:edge     # .output/edge-mv3
npm run build:firefox  # .output/firefox-mv3
npm run zip            # .output/*-chrome.zip, for Chrome Web Store
npm run zip:edge       # .output/*-edge.zip, for Microsoft Edge Add-ons
npm run zip:firefox    # .output/*-firefox.zip and a source archive, for addons.mozilla.org
```

- **The version number** comes from `version` in `package.json`.
- **Firefox:** the extension ID is `zotero-translator-generator@sstraume97.github.io` (`browser_specific_settings.gecko.id` in `wxt.config.ts`). The lowest version is 128. `data_collection_permissions` is set to `none`, as addons.mozilla.org requires for new extensions.
- **The description in the manifest** is localised in `public/_locales/{en,nb}/messages.json`.
- **The Firefox build** does not have the engine (`public/engine*` and `engine-main.js`), see [Zotero's engine](#zoteros-engine).
- **Licences:** `wxt.config.ts` adds `LICENSE.txt` and `THIRD-PARTY-LICENSES.txt` (made from `package-lock.json`) to every build.
- **CI:** `.github/workflows/ci.yml` runs the type check, the tests and the builds for Chrome and Firefox on pushes to `main` and in pull requests. The job `lint-examples` runs zotero/translators' ESLint setup on `examples/`.
- **Releases:** `.github/workflows/release.yml`, see [How to make a new version](#how-to-make-a-new-version).

### The website

[The website](https://sstraume97.github.io/Zotero-Translator-Generator/) is built by `scripts/build-site.mjs` from the Markdown files in the repository, in both languages, so the documentation is only written once. The front page, the menus and the list of pages are in `site/content.mjs`, and the style and the search in `site/style.css` and `site/site.js`. `.github/workflows/pages.yml` publishes it when something it is made from changes on `main`. The source under *Settings → Pages* must be *GitHub Actions*.

Diagrams are written in [Mermaid](https://mermaid.js.org/) in code blocks marked `mermaid`, with `accTitle` and `accDescr` for those who cannot see them. GitHub draws them itself. For the website they are drawn while it is built, so nothing extra is loaded, and the look is in `site/style.css` (`.diagram`). Keep them vertical (`flowchart TD`), so that they fit a phone. `site/fonts/schibsted-grotesk.json` has the widths of the letters in the website's font, so that the boxes fit the text; it is made with `npx mermaid font-table`. Only flowcharts are set up; other types need their own `@mermaid-js/diagram-…` package.

A new document must be added to `PAGES` in `site/content.mjs`, at the same place in both languages. `tests/site.test.ts` checks that every document is included, that all links work, and that the code in the example on the front page is what the generator writes.

### The browser stores

The packages from a release can be uploaded to the Chrome Web Store, Microsoft Edge Add-ons and addons.mozilla.org. This is done by hand and has not been done yet. addons.mozilla.org also asks for the source code (`*-sources.zip`), because the code is built and minified.

## 12. Versions and releases

### Version numbers

The extension follows [semantic versioning](https://semver.org/) in the form `MAJOR.MINOR.PATCH`:

| Part | Increased when | Example |
|---|---|---|
| `PATCH` | Bug fixes without new functionality | 0.2.0 → 0.2.1 |
| `MINOR` | New functionality, or (before 1.0) changes that are not backwards compatible | 0.2.1 → 0.3.0 |
| `MAJOR` | Changes that are not backwards compatible, after 1.0 | 1.4.2 → 2.0.0 |

“Not backwards compatible” means in particular changes that stop saved projects or files with embedded settings from being opened as before. Such changes also require `version` in `TranslatorSpec` to be increased (see [chapter 5](#5-the-data-model)).

The version number has one source: `version` in `package.json`. WXT writes it to `manifest.json`, and the panel shows it in the footer (`browser.runtime.getManifest().version`). The browser stores require a higher version for each upload, and Chromium only accepts up to four numbers separated by full stops. Therefore, don't use pre-release suffixes such as `-beta.1`.

### Changelog

All notable changes are recorded in the [changelog](../CHANGELOG.md), in English in `CHANGELOG.md` and in Norwegian in `docs/nb/CHANGELOG.md`, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Changes are added under *Unreleased* as they are made, grouped as *Added*, *Changed*, *Fixed*, *Removed* and *Security*.

### How to make a new version

1. Move the entries under *Unreleased* in both changelogs to a new heading with the version number and date, and update the comparison links at the bottom of the files.
2. Increase the version in `package.json` and `package-lock.json`:

   ```bash
   npm version minor --no-git-tag-version    # or patch / major
   ```

3. Check the text of the release:

   ```bash
   node scripts/release-notes.mjs
   ```

4. Commit, and get the change into `main`.
5. Tag the version on `main`. Either with git:

   ```bash
   git tag v0.7.0 && git push origin v0.7.0
   ```

   or on GitHub: **Releases → Draft a new release**, enter `v0.7.0` as a new tag on `main`, leave the text empty and choose **Publish release**.

The tag starts the workflow `release.yml`. It checks that the tag matches the version, runs the type check and the tests, builds the packages for Chrome, Edge and Firefox and the source archive, and publishes them with checksums and the text from the changelog. The workflow can also be started by hand under **Actions → Release → Run workflow**. The packages are then built without anything being published.

Finally, check that the version number at the bottom of the panel matches the new version.

### Development builds

Between versions, development builds keep the same version number. When you load a new build in the browser, the extension must be reloaded on the extensions page (↻), and open tabs must be reloaded. See [Troubleshooting](troubleshooting.md#the-extension-does-not-work-after-an-update).

## 13. Recipes for common changes

### New clean-up (transform)

1. `model.ts`: add the variant to `Transform`.
2. `generator.ts`: add code in `transformExpr`. Use `paren()` around the incoming expression when it gets a method or an operator.
3. `evaluate.ts`: add the same effect in `applyTransform` (and in `zu.ts` if a helper function is needed).
4. `importer.ts`: recognise the code in `parseValue`, so that the round trip is still complete.
5. `mapping.tsx`: add it to `TRANSFORMS` (and to the UI for any settings).
6. `i18n.ts`: texts in both languages.
7. Tests: put the transform in a generator test that runs the code, and in the round-trip test.
8. Documentation in both languages: the user guide (5.3), the generated code reference (6) and, if relevant, editing existing translators (6).

### New source type or new attribute

The same pattern as above: `ValueSource` → `sourceExpr` (possibly with a helper function like `LABEL_HELPER`, included through a `uses…` function in `generateTranslator`) → `readSource` → `parseValue` (and `HELPERS` for the helper function) → `sourceUses` in `robustness.ts` → `SourceEditor` in `mapping.tsx` → `migrateSpec` if the model gets new required fields.

### New helper function in the generated code

Examples: `fillTemplate`, `formatDate` and `getJSONLD`.

1. Write the function as a constant (`*_HELPER`) in `generator.ts`, and include it in `generateTranslator()` only when it is used (`uses…(spec)`, which goes through `allSources()` or `allTransforms()`).
2. Mirror it exactly in `evaluate.ts`, and add the name to `HELPERS` in `importer.ts`, so that the function does not give the warning *Helper functions*.
3. Check that the code passes zotero/translators' ESLint (e.g. `camelcase`, `quote-props`, `brace-style: stroustrup`, `no-lone-blocks`, unused parameters with `_`), for instance by using it in an example and running `npm run lint-examples`.

### New condition for type rules

`RuleCondition` → `conditionExpr` in `generator.ts` → `conditionMatches` in `evaluate.ts` → `parseCondition` in `importer.ts` → `newCondition` and the form in `rules.tsx`.

### New language in the user interface

1. Add a new object of the type `Strings` in `i18n.ts`, add it to `Language`, `strings` and `resolveLanguage`, and to the list at the bottom of `App.tsx`.
2. Add the language code to `LOCALES` in `scripts/update-schema.mjs`, run `npm run update-schema`, and extend `setSchemaLocale`.
3. Add `public/_locales/<code>/messages.json`.

### Updating the Zotero schema

`npm run update-schema`, run the tests and commit `src/assets/schema.json`. Also run `npm run update-engine`, so that the engine uses the same schema.

### Updating Zotero's engine

`npm run update-engine`, build, and check the preview and *Run all tests* in Edge or Chrome (see [chapter 9](#9-tests)). Commit `public/engine/` and `src/vendor/zotero/`.

## 14. Conventions

- **Code and comments** are written in English; text for users goes through `i18n.ts`.
- **Generated code** must follow zotero/translators: tab indentation, single quotes, the structure in `.bin/templates/web.js`, no deprecated functions (`ZU.doGet`, `ZU.processDocuments`).
- **The generator and the preview** must give the same result; the test “produces code that yields the same item as the live preview” must always pass.
- **The importer** must be able to read everything the generator makes, without warnings.
- **The documentation** is in English in `docs/` and in Norwegian in `docs/nb/`. English is the primary language, and the chapters are the same in both.
- **Line breaks** are LF in the repository (`.gitattributes`).

## 15. Licence and third-party content

The extension is licensed under the GNU Affero General Public License, version 3 or later (AGPL-3.0-or-later), the same licence as Zotero. The full text of the licence is in [LICENSE](../LICENSE).

**Licence notices.** The following is in place and must be maintained:

- Every source file (`src/`, `scripts/`, `tests/`, `wxt.config.ts`) starts with a notice of this form, as the FSF recommends:

  ```ts
  // SPDX-License-Identifier: AGPL-3.0-or-later
  // Copyright (C) 2026 Sondre Bogen-Straume
  ```

  New files must get the same notice. Contributors can add their own copyright line.
- The side panel shows a notice at the bottom with the copyright, that the program comes without warranty, the licence and a link to the source code and licence (“Appropriate Legal Notices”, AGPL sections 0 and 5 d).
- `package.json` has `"license": "AGPL-3.0-or-later"`.

**Distribution.** The AGPL requires that recipients of the program can get access to the corresponding source code (section 6). If the extension is published (e.g. in a browser store), the source code must be available to the recipients, for instance because the GitHub repository is public or because the source archive (`npm run zip:firefox` makes one) is made available. The source archive comes with every release, and the link in the panel points to the GitHub repository.

**Trademarks.** Zotero is a trademark of the Corporation for Digital Scholarship. The project is independent and not affiliated with or endorsed by Zotero.

**Third-party content:**

- `src/assets/schema.json` is an extract of [zotero/zotero-schema](https://github.com/zotero/zotero-schema), which Zotero publishes for use in third-party applications.
- `public/engine/zotero/` and `src/vendor/zotero/` are Zotero's own code, unchanged: [zotero/translate](https://github.com/zotero/translate), [zotero/utilities](https://github.com/zotero/utilities), and the translators Embedded Metadata and RDF from [zotero/translators](https://github.com/zotero/translators). The copyright belongs to the Corporation for Digital Scholarship and the Center for History and New Media at George Mason University, and the code is licensed under AGPL-3.0 or later, the same licence as the extension. The licence text is included (`COPYING`), and the commits are in `VERSIONS.json`. The source code is available in the repositories above and in this repository. The exceptions are `xregexp-all.js` in zotero/utilities (MIT) and the RDF files in `src/rdf/`, which build on rdflib.js and Tabulator (W3C and MIT licences); both are compatible with the AGPL.
- The translators the extension makes get Zotero's AGPL licence block (see [Generated code reference](generated-code.md#3-the-licence-block)).
- Dependencies: Preact, acorn, acorn-walk and CodeMirror with Lezer (all MIT, compatible with the AGPL).
