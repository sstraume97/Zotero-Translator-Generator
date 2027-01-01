# Zotero Translator Generator

**English** · [Norsk](README.nb.md)

A browser extension (Edge, Chrome and Firefox) for making and editing
[Zotero translators](https://www.zotero.org/support/dev/translators) visually. You choose an
item type and click the title, authors, date and so on on the web page, and the extension writes
a finished web translator that follows the conventions in
[zotero/translators](https://github.com/zotero/translators).

<img src="docs/screenshot-panel.png" alt="The side panel" width="420">

## Installation

1. Download the package for your browser (Edge, Chrome or Firefox) from [Releases](https://github.com/sstraume97/Zotero-Translator-Generator/releases/latest).
2. **Edge and Chrome:** unpack it, open `edge://extensions` or `chrome://extensions`, turn on *Developer mode*, choose *Load unpacked* and select the folder.
   **Firefox:** open `about:debugging#/runtime/this-firefox`, choose *Load Temporary Add-on* and select the zip file.
3. Click the extension's icon to open the panel. You choose the language (English or Norwegian) at the bottom.

There is more about installing and updating in the [user guide](docs/user-guide.md#1-installation).

## Documentation

Thorough documentation is on [the website](https://sstraume97.github.io/Zotero-Translator-Generator/) and in [`docs/`](docs/README.md):

- [User guide](docs/user-guide.md): installation, workflow and all settings
- [Editing existing translators](docs/editing-existing.md)
- [Generated code reference](docs/generated-code.md)
- [Troubleshooting and questions](docs/troubleshooting.md)
- [Zotero's translators: what is supported](docs/zotero-translators.md)
- [Support and roadmap](docs/support-and-roadmap.md)
- [Analysis of zotero/translators](docs/analysis-of-zotero-translators.md)
- [Developer guide](docs/development.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

## What it does

- **Pick metadata on the page.** The element picker makes robust CSS selectors and avoids
  presentation classes and generated class names (`css-1x2y3z`, `mt-4` …), as
  [Zotero's guidelines](https://github.com/zotero/translators/blob/master/AGENTS.md) recommend.
  For lists (authors, tags, result links), the choice is generalised to all similar elements.
- **Several document types on the same website.** Type rules choose the item type for each page from
  the address, an element or a value (e.g. `DC.Type` = “Report” → Report, “Circular” → Statute).
  Fields, people and attachments can be limited to certain types, and field names are translated per type.
- **All item types and fields in Zotero's schema**, with English or Norwegian names.
- **Sources:** elements (text or attribute, first or all matches, with elements to ignore),
  meta tags, labels in fact boxes (“Date: …”), JSON-LD (schema.org), fixed values and the page's
  address, with fallback sources when a value is missing. **Templates** put several values
  together, e.g. “Act {date} [No. {number}] {title}”. Embedded Metadata can be used as a base.
- **Clean-up:** extract with regex, replace, date → ISO (`ZU.strToISO`), write out a date
  (“May 20, 2005”), look up in a table (code → name), clean DOI/ISBN/ISSN, Title Case,
  prefix/suffix. Fields can be set **only when** a value matches a pattern.
- **People and tags** from elements, meta tags or one value (label, template, JSON-LD …),
  with splitting on separators and clean-up of each name.
- **Notes**, e.g. the references in a court decision.
- **Several attachments:** PDF, Word, Excel, EPUB, other files or just links, with address filters,
  titles from the link text and no duplicates.
- **Detection** with a URL pattern and/or an element, and list/search pages
  (`getSearchResults` + `Zotero.selectItems`).
- **Preview with Zotero's own engine** (zotero/translate) in Edge and Chrome: the downloaded file
  is run on the page, including Embedded Metadata, and the result is what Zotero would have saved.
- **Test cases** from the pages you visit, **Run all tests** with the same comparison as Zotero's
  test runner, and a **selector check** that shows the number of matches for each selector on each test page.
- **Code editor and partial editing:** hand-written translators are edited in the panel without anything
  being lost. The settings only change the parts they show, and the rest stays as custom code.
- **Claude Code** (optional) can explain, analyse and fix the code. Changes are shown as suggestions
  that you approve.
- **Code** that follows the template `.bin/templates/web.js` with the right JSON header, licence block and
  `testCases`, and that passes zotero/translators' lint. It can be downloaded as `.js` or copied.

The [`examples/`](examples/) folder has finished setups for three Norwegian websites: Regjeringen.no
(the government), Stortinget (the parliament) and Lovdata (laws and court decisions).

## Editing existing translators

Under **Open…** you can get a translator from:

- **a file** on your computer,
- **Zotero on this computer.** The extension asks Zotero desktop (through the connector server at
  `127.0.0.1:23119`, the same one Zotero Connector uses) which translators match the page you
  are on, or searches all installed ones,
- **zotero/translators on GitHub.**

What happens next depends on the file:

| The file is … | Result |
|---|---|
| made with this extension (with embedded settings) | Opens exactly as you left it. If the code was edited by hand afterwards, you are told. |
| hand-written | The code is analysed (with [acorn](https://github.com/acornjs/acorn)), and known patterns become settings, also through variables and simple helper functions. The rest (API calls, custom logic …) is shown as custom code. |

For hand-written translators, **“Edit the code”** is chosen automatically. A change in the panel then
rewrites only that one value in the code, and everything else is left alone. Logic the panel does not
understand can be changed in the code editor or with help from
[Claude Code](docs/editing-existing.md#7-claude-code).

<img src="docs/screenshot-code.png" alt="The code editor" width="420">

Projects are saved in the extension (☰), so you can continue later. With **“Embed settings in the
file”**, the settings are put in a comment block in the `.js` file, so that the file can be opened
again anywhere. Turn this off for files you submit to zotero/translators.

## Installing the translator in Zotero

Put the `.js` file in the `translators` folder in Zotero's data directory and restart Zotero, or
paste it into [Scaffold](https://www.zotero.org/support/dev/translators/scaffold)
(*Tools → Developer → Translator Editor*) to test and save it. Scaffold is also the place
to run and update the tests before you submit a translator.

## Development

Requires Node 22.12+.

```bash
npm install
npm run dev            # Chrome with automatic reload
npm run build:edge     # → .output/edge-mv3
npm run build          # → .output/chrome-mv3
npm run build:firefox  # → .output/firefox-mv3
npm test               # unit tests (vitest)
npm run compile        # type check
```

Loading a development version:

- **Edge:** `edge://extensions` → turn on *Developer mode* → *Load unpacked* → select `.output/edge-mv3`.
- **Chrome:** `chrome://extensions` → *Developer mode* → *Load unpacked* → `.output/chrome-mv3`.
- **Firefox:** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* →
  `.output/firefox-mv3/manifest.json`. Firefox requires you to grant access to web pages
  the first time (the button is shown in the panel).

Click the extension's icon to open the side panel (sidebar in Firefox).

### Structure

```
src/
  lib/
    model.ts          TranslatorSpec – everything the user sets
    generator.ts      spec → translator code (header, detectWeb, getSearchResults, doWeb, scrape, testCases)
    translatorFile.ts read/write whole files, embedded spec, new header around edited code
    importer.ts       existing translator → spec (pattern recognition with acorn)
    codeLinks.ts      writes changed settings into hand-written code, only where they are
    codeProject.ts    code edited directly: open, read again, change from the panel
    xpath.ts          XPath → CSS when there is an exact equivalent
    claude.ts         questions to Claude Code, and suggestions from the answers
    evaluate.ts       runs the spec on the page (matches, values, preview in Firefox)
    engine.ts         the panel's side of the engine: start, runs, network for the engine
    engineProtocol.ts messages between the panel and the engine
    robustness.ts     the selector check on the test pages
    selector.ts       selector generation and meta tags
    zu.ts             approximate Zotero.Utilities functions (preview in Firefox)
    schema.ts         Zotero's schema (src/assets/schema.json)
    sources.ts        Zotero desktop (connector server) and GitHub
  entrypoints/
    content.ts        element picker, highlighting, evaluation in the page
    background.ts     opens the side panel/sidebar
    engine-main.ts    the engine: runs translators with zotero/translate in a sandbox page
    sidepanel/        the user interface (Preact)
tests/                vitest; runs generated code in an imitated Zotero sandbox
public/
  engine.html         the sandbox page for the engine (Chrome/Edge)
  claude-bridge.mjs   the program that connects the panel to Claude Code on your computer
  engine/zotero/      Zotero's code (zotero/translate, zotero/utilities, schema, EM and RDF)
site/                 the front page, style and search of the website
src/vendor/zotero/    the comparison from Zotero's test runner (test.mjs, diff.mjs)
scripts/
  update-schema.mjs   fetches a new schema from zotero/zotero-schema
  update-engine.mjs   fetches Zotero's engine again
  lint-examples.mjs   runs zotero/translators' ESLint on examples/
  release-notes.mjs   writes the text of a release from the changelog
  build-site.mjs      builds the website from the documentation
  make-icons.mjs      draws the icons
```

The tests check, among other things, that the generated code gives the *same* item as the preview,
and that generate → import → generate gives byte-identical code. The importer has also been run on
all 708 web translators in zotero/translators without crashing. Generated files pass
zotero/translators' own ESLint setup without remarks.

### Updating the Zotero schema and the engine

```bash
npm run update-schema
npm run update-engine
```

## Limitations

- Firefox does not have sandbox pages for extensions, so Zotero's engine cannot run there.
  The preview is then approximate, and test results cannot be compared (the selector check works).
- Pages that load their content through JavaScript APIs, or that need export in RIS/BibTeX,
  must still be written as code, in the code editor or with help from Claude Code.
- *Run all tests* fetches the pages without JavaScript, as Zotero's test runner does. Pages that build
  their content with JavaScript need *Wait for scripts*.

## Contributing

Bug reports, suggestions and code are welcome, in English or Norwegian. See [Contributing](CONTRIBUTING.md). Report security problems [privately](SECURITY.md).

## Sources

- [Zotero: Translators](https://www.zotero.org/support/dev/translators) and
  [Writing Translator Code](https://www.zotero.org/support/dev/translators/coding)
- [zotero/translators](https://github.com/zotero/translators) (template, header and test format, lint)
- [zotero/zotero-docs](https://github.com/zotero/zotero-docs/tree/main/content/dev)
- [zotero/translate](https://github.com/zotero/translate)
- [Scaffold](https://www.zotero.org/support/dev/translators/scaffold)
- [Exposing metadata](https://www.zotero.org/support/dev/exposing_metadata)
- [Citoid: Creating Zotero translators](https://www.mediawiki.org/wiki/Citoid/Creating_Zotero_translators)

## Licence

Copyright © 2026 Sondre Bogen-Straume.

The extension is free software, licensed under the [GNU Affero General Public License, version 3 or later](LICENSE) (AGPL-3.0-or-later), the same licence as Zotero. It comes without any warranty; see the licence for details.

- Translators you make with the extension get Zotero's standard licence block with the same licence, as zotero/translators requires.
- `src/assets/schema.json` is an extract of [zotero/zotero-schema](https://github.com/zotero/zotero-schema), which Zotero publishes for use in third-party applications.
- `public/engine/zotero/` and `src/vendor/zotero/` are Zotero's own code ([zotero/translate](https://github.com/zotero/translate), [zotero/utilities](https://github.com/zotero/utilities), and Embedded Metadata and RDF from zotero/translators), unchanged and licensed under AGPL-3.0 or later (with some MIT- and W3C-licensed parts, see the [developer guide](docs/development.md#15-licence-and-third-party-content)). The copyright belongs to the Corporation for Digital Scholarship and the Center for History and New Media at George Mason University. See `COPYING` and `VERSIONS.json` in the folder.
- The dependencies Preact, acorn, acorn-walk and CodeMirror are MIT-licensed, which is compatible with the AGPL. Their licences come with the packages (`THIRD-PARTY-LICENSES.txt`).

Zotero is a trademark of the Corporation for Digital Scholarship. This project is independent, and is not affiliated with or endorsed by Zotero.
