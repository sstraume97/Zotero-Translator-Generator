# Changelog

**English** · [Norsk](docs/nb/CHANGELOG.md)

All notable changes to Zotero Translator Generator are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the version numbers follow [semantic versioning](https://semver.org/) (see the [Developer guide](docs/development.md#12-versions-and-releases)).

## [Unreleased]

### Added

- **A website** with the documentation in English and Norwegian, and search: <https://sstraume97.github.io/Zotero-Translator-Generator/>.

### Changed

- The diagrams in the developer guide are now drawn with Mermaid instead of text characters, so that they fit the screen, also on a phone.

## [0.7.0] – 2026-12-30

First public release.

### Added

- **Language choice** at the bottom of the panel: same as the browser, English or Norwegian bokmål. It applies to the panel, the names of item types, fields and roles, and the help text in the element picker.
- **Documentation in English.** The Norwegian documentation is in `docs/nb/`.
- **Finished packages** for Edge, Chrome and Firefox under *Releases* on GitHub. They are built automatically when a version is tagged.
- Templates for issues and pull requests, contributing guidelines, a code of conduct and a security policy.
- The licence text and the licences of the included packages now come with the extension itself (`LICENSE.txt` and `THIRD-PARTY-LICENSES.txt`).

### Changed

- The examples in the fields are no longer Norwegian when the panel is in English.
- The documentation now says that building requires Node.js 22.12 or newer. The build tools already required it.

## [0.6.0] – 2026-12-30

Editing hand-written translators.

### Added

- **Code editor** in the panel, with syntax colours, search, undo and marking of syntax errors. The preview, the tests and the download use the code as it stands.
- **Partial editing:** a change in the panel rewrites only that one value in hand-written code. Everything else stays character by character, and changes that cannot be made safely are refused with an explanation.
- **Custom code** is shown in each section and marked in the editor. Fields show the line they are on, and the condition they are set under.
- **Claude Code** can explain, analyse and fix the code, through a small program on your own computer (`claude-bridge.mjs`). Suggestions are shown as a comparison and are only used when you accept them.
- **Wider recognition:** simple helper functions, variables, `match()` with groups, `slice()`, XPath with a CSS equivalent, text put together from parts, `JSON.parse` of JSON-LD, more kinds of loops, and values in `if` branches.
- [Analysis of zotero/translators](docs/analysis-of-zotero-translators.md) and the test `tests/corpus.test.ts`, which runs on the whole collection.

### Changed

- The mode *Keep the original code* is replaced by *Edit the code*. Saved projects are converted automatically. In projects that used the old mode, the settings are read from the code again.
- The message shown on opening now says that custom code is kept, instead of looking like an error.
- Logic in `detectWeb` that is not understood is now always reported. Some of it could previously be dropped without a warning.

## [0.5.0] – 2026-09-23

Expressiveness: what was needed to recreate the translators for Regjeringen.no, Stortinget and Lovdata in full.

### Added

- **Templates:** the source *Put together (template)* combines several values, e.g. “Lov {dato} [nr. {nr}] {tittel}”. Each part has its own source, fallback sources and clean-ups; text in `[ … ]` is left out when a value in it is empty.
- **Look up in table:** a clean-up that replaces codes with names (`hr` → “Norges Høyesterett”). The table becomes a constant at the top of the code.
- **Write out date:** “2005-05-20” → “20. mai 2005” or “May 20, 2005”.
- **JSON-LD (schema.org)** as a source, with suggested paths from the page.
- **Only when…:** a field is only set when a value on the page matches (or does not match) a pattern.
- **People and tags from one value** (label, meta tag, template, JSON-LD …) and **clean-up of each name or tag**, e.g. to remove “Judge” before the name.
- **Notes**, with a heading and line breaks.
- The selector check also counts matches in template parts, conditions, JSON-LD, people from one value and notes.
- The examples use the new features: full act title, court from a table, judges, tags and references for Lovdata; conditional short title and the committee as author for Regjeringen.no; session for Stortinget. The Lovdata example was checked against lovdata.no.
- The test page `lovdata-dom.html` (HR-2021-2580-A) and the tests in `tests/features.test.ts`.

### Changed

- The settings format is version 3. Projects and files from earlier versions are migrated automatically.
- The importer recognises tables, templates, JSON-LD, date formatting, conditions, people and tags from one value, clean-ups of names, and notes.

### Fixed

- `detectWeb` gets `_doc`/`_url` for parameters that are not used (e.g. without detection conditions), as zotero/translators' lint requires.
- A field or template part whose element was not chosen yet gave `text(doc, '')` in the code, which fails in Zotero. The field is now left out, and an empty template part gives an empty value.

## [0.4.0] – 2026-09-23

Preview and testing with Zotero's own engine.

### Added

- **Zotero's engine:** in Edge and Chrome, the translator file is run with Zotero's own translation architecture ([zotero/translate](https://github.com/zotero/translate) and [zotero/utilities](https://github.com/zotero/utilities)). The preview therefore shows what Zotero would have saved, with fields from Embedded Metadata, `libraryCatalog`, `shortTitle`, Zotero's own helper functions and errors such as “No title specified for item”. The engine also runs the original code in “keep the code” mode, including hand-written translators with their own helper functions.
- **Exact test cases:** *Add this page as a test* uses the result from the engine, cleaned as Scaffold does it.
- **Run all tests:** fetches each test page and compares with the expected result by the rules of Zotero's test runner, with a diff and the button *Use the new result*.
- **Wait for scripts** (`defer`) per test: the page is loaded in a background tab before the translator is run.
- **Selector check:** a table with the number of matches for each selector on each test page.
- Debug log (`Z.debug()`) and a notice when the target does not match the address.
- `npm run update-engine` fetches Zotero's engine again; `npm run lint-examples` and a CI job run zotero/translators' ESLint setup on the examples.

### Changed

- Firefox does not have sandbox pages for extensions and still uses the approximate preview. The engine is not in the Firefox build.
- The preview and the test cases have moved to `sidepanel/testing.tsx`; the example setups in the tests are in `tests/exampleSpecs.ts`.

## [0.3.0] – 2026-09-23

Built on the translators for Regjeringen.no, Stortinget and Lovdata, which use several document types and several attachments.

### Added

- **Type rules:** item type per page from the address, an element or a value on the page (e.g. the meta tag `DC.Type`), with a default type or “not detected” for pages without a match.
- **“Applies to”:** fields, people and attachments can be limited to certain type rules. Field names are translated automatically per item type (`title` → `nameOfAct` for statutes and the like).
- **Several attachments:** a list of rows for PDF, Word, Excel, PowerPoint, EPUB, HTML, other files and links, with all/first match, address filter, title from the link text, address from an attribute (e.g. a meta tag) and removal of duplicates.
- **New sources and options for fields:** label in a fact box, all matches joined with a separator, ignored child elements, and fallback sources (“if empty, use…”).
- People and tags can be read from attributes (e.g. meta tags), and tags can be split on separators.
- Example files in `examples/` for Regjeringen.no, Stortinget and Lovdata.
- Documentation: [Zotero's translators: what is supported](docs/zotero-translators.md) and [Support and roadmap](docs/support-and-roadmap.md), and an updated user guide, reference and developer guide.

### Changed

- The settings format is version 2. Projects and files from 0.1–0.2 are migrated automatically; the PDF link becomes an attachment row.
- Consecutive code with the same type condition is collected in one block.
- The importer recognises type rules, “Applies to” blocks, attachment loops and the new sources, and looks up variables where they are declared.

### Fixed

- The importer could mix up variables with the same name in different blocks (e.g. `fileURL` in two attachment loops).
- `getVariant` does not get the parameter `url` when no rule uses it, as zotero/translators' lint requires.

## [0.2.0] – 2026-09-23

### Changed

- The extension is licensed under the GNU Affero General Public License, version 3 or later (AGPL-3.0-or-later), the same licence as Zotero. All source files have a licence notice.

### Added

- A footer in the side panel with the version number, copyright, licence and a link to the source code.
- A warning in the *Code* section when the settings contain invalid regular expressions.
- Documentation in `docs/`: user guide, editing existing translators, generated code reference, troubleshooting and developer guide.
- This changelog.

### Fixed

- An invalid regular expression (e.g. while it was being typed) could make the code section in the panel crash.
- A field that was mapped twice gave invalid code with Embedded Metadata; now the first mapping is used, as in the preview.
- The importer read `url.indexOf('x') == -1` as “the address contains x”; now only comparisons that mean “contains” are accepted.

## [0.1.0] – 2026-09-23

First version.

### Added

- Side panel (Edge/Chrome) and sidebar (Firefox) for making web translators visually.
- Element picker with robust selector generation, mapping of fields and people, clean-ups, detection of single and list pages, preview and test cases.
- Code generation following the template and conventions in zotero/translators, optionally building on Embedded Metadata.
- Opening existing translators from a file, from Zotero on the computer and from zotero/translators on GitHub, with embedded settings and the mode “keep the original code”.
- Saving projects in the extension.

[Unreleased]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/v0.7.0...HEAD
[0.7.0]: https://github.com/sstraume97/Zotero-Translator-Generator/releases/tag/v0.7.0
[0.6.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/8267b36...a091c7e
[0.5.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/5312f45...8267b36
[0.4.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/cdd9ac4...5312f45
[0.3.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/e44de5b...cdd9ac4
[0.2.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/9799fab...e44de5b
[0.1.0]: https://github.com/sstraume97/Zotero-Translator-Generator/tree/9799fab
