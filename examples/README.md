# Examples

**English** · [Norsk](README.nb.md)

Translators made with the extension, with embedded settings. They recreate the translators for three Norwegian websites, Regjeringen.no (the government), Stortinget (the parliament) and Lovdata (laws and court decisions), and show the features from version 0.3.0 (type rules, several attachments, label sources, all matches, ignored elements and fallback sources) and 0.5.0 (templates, tables, date formatting, conditions, people and tags from one value with clean-up, and notes). “Eksempel” in the names is Norwegian for “example”.

| File | Shows |
|---|---|
| `Regjeringen.no (eksempel).js` | Item type from the meta tag `DC.Type` (book, statute, document, otherwise web page); fields per type; tags from a comma-separated meta tag; main PDF, all appendices for official reports (NOU), Word and EPUB; short title only when `DC.Title` has a subtitle; the committee as author, extracted from the description with a regex |
| `Stortinget (eksempel).js` | Item type from the address, otherwise not detected; reference and session with an en dash; tags from repeated meta tags; PDF from a meta tag and links without duplicates |
| `Lovdata (eksempel).js` | Item type from the address (act or court decision); full act title put together with a template, a table and a written-out date; the ministry as author from the fact box; summary without “Sist endret” (last changed); history from all amendment paragraphs. For court decisions: the court from the code in the address through a table, judges split and cleaned, keywords as tags and the references as a note |

**Use:** open the file in the extension with **Open… → From file**, and continue working on it. The files have their own translator IDs and names with “(eksempel)”, so they do not replace existing translators in Zotero.

What the examples cover and do not cover compared with the hand-written translators is described in [Support and roadmap](../docs/support-and-roadmap.md#2-three-examples-regjeringenno-stortinget-and-lovdata).

The settings are in `tests/exampleSpecs.ts`, and the files are made from `tests/examples.test.ts` with `BUILD_EXAMPLES=1 npx vitest run tests/examples.test.ts`.
