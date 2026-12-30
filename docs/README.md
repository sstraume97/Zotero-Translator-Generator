# Documentation

**English** · [Norsk](nb/README.md)

The documentation for Zotero Translator Generator has these parts:

| Document | Contents | For |
|---|---|---|
| [User guide](user-guide.md) | Installation, workflow and every setting in the side panel, section by section | Everyone who makes translators |
| [Editing existing translators](editing-existing.md) | Opening translators from a file, Zotero and GitHub, what is recognised, the code editor, partial editing and Claude Code | Everyone who develops or maintains translators |
| [Generated code reference](generated-code.md) | What code each setting gives, the file format, the embedded settings block and the test format | Those who want to understand or adapt the generated code, or submit translators to zotero/translators |
| [Zotero's translators: what is supported](zotero-translators.md) | Reference for Zotero's translator system: types, file format, API, helper functions, test cases, conventions, tools and agent skills | Those who want to know what translators can do |
| [Support and roadmap](support-and-roadmap.md) | What the extension covers of Zotero's translator system, a review of the translators for Regjeringen.no, Stortinget and Lovdata, and what will be developed next | Everyone who considers whether the extension suits a task |
| [Analysis of zotero/translators](analysis-of-zotero-translators.md) | What logic the 708 web translators use, and how much of it the extension can read | Those who want to know what is recognised, and why |
| [Troubleshooting and questions](troubleshooting.md) | Common problems and solutions | Everyone |
| [Developer guide](development.md) | Architecture, modules, messages, storage, tests, building and versions | Those who change the extension itself |
| [Contributing](../CONTRIBUTING.md) | How to report errors, suggest changes and submit code | Everyone who wants to contribute |
| [Changelog](../CHANGELOG.md) | What has changed in each version | Everyone |

## Terms

The documentation uses these terms consistently:

- **Translator:** a JavaScript file that tells Zotero how to get metadata from a certain kind of web page. This extension makes *web translators* (`translatorType` 4).
- **Item:** an entry in Zotero (book, report, journal article etc.). *Element* is used for HTML elements on the web page.
- **Item type:** Zotero's classification of an item, e.g. `report` (Report) or `journalArticle` (Journal Article).
- **Field:** a property of an item, e.g. `title`, `date` or `institution`. Which fields exist depends on the item type.
- **Selector:** a CSS expression that points to one or more HTML elements on the page, e.g. `h1.publication-title`.
- **Settings (spec):** everything you set in the side panel. The settings are saved as a project, and the code is generated from them.
- **Embedded Metadata (EM):** Zotero's general translator that reads standardised meta tags (Highwire Press, Dublin Core, OpenGraph, COinS and more). A translator can build on EM and only override some fields.
- **Custom code:** parts of a translator that no setting in the panel shows. They stay unchanged when the settings change.
- **Type rule:** a rule that decides the item type for pages of a certain document type (e.g. NOU → Book). Settings can be limited to certain rules with “Applies to”.
- **Zotero's engine:** Zotero's own code for running translators ([zotero/translate](https://github.com/zotero/translate) with [zotero/utilities](https://github.com/zotero/utilities)). From version 0.4.0 it comes with the extension and is used for the preview and the test runs in Edge and Chrome.
- **Scaffold:** Zotero's built-in translator editor (*Tools → Developer → Translator Editor*), used to test translators and run test cases.
