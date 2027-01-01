# Editing existing translators

**English** · [Norsk](nb/redigere-eksisterende.md)

The extension can open translators that already exist, whether they were made with the extension or written by hand. This lets you continue your work later, fix a translator when the website changes, or use an existing translator as a starting point for a new one.

## Contents

1. [Opening a translator](#1-opening-a-translator)
2. [Two kinds of files](#2-two-kinds-of-files)
3. [What happens when a file is opened](#3-what-happens-when-a-file-is-opened)
4. [The import message and the warnings](#4-the-import-message-and-the-warnings)
5. [Two ways to save](#5-two-ways-to-save)
6. [What is recognised in hand-written code](#6-what-is-recognised-in-hand-written-code)
7. [Claude Code](#7-claude-code)
8. [Typical workflows](#8-typical-workflows)
9. [Important about translator IDs and automatic updates](#9-important-about-translator-ids-and-automatic-updates)

---

## 1. Opening a translator

Click **Open…** in the top bar. The dialog has three sources.

### From file

**Choose .js file…** opens a translator file from your computer, e.g. a file you downloaded from the extension earlier, or a file from the `translators` folder in Zotero's data directory.

### From Zotero on this computer

The extension asks Zotero desktop directly, the same way Zotero Connector does. Zotero must be running.

- **Translators for this page** shows the translators Zotero considers for the page you are on, i.e. those with a *target* that matches the address. The list often includes general translators such as Embedded Metadata, COinS, unAPI and DOI, which match all pages.
- **Search all installed** searches the names of all web translators installed in Zotero (up to 30 results are shown). The list is fetched the first time the search field gets focus.

Click a name to open the translator. The message *Zotero is not running (or the connector server is off)* means that Zotero's local service for browser extensions does not answer. Usually this means that Zotero has not been started. Zotero Connector in the browser uses the same service and will not get through either.

Technically, the extension uses Zotero's local connector server at `http://127.0.0.1:23119` with the endpoints `/connector/ping`, `/connector/getTranslators` and `/connector/getTranslatorCode`. See the [Developer guide](development.md#8-zotero-and-github).

### From zotero/translators on GitHub

Searches the file names in the public [zotero/translators](https://github.com/zotero/translators) repository (up to 30 results are shown) and opens the latest version from the main branch (`master`). The list of files is fetched the first time the search field gets focus. GitHub limits the number of unauthenticated requests (60 an hour per IP address); when the limit is reached, an error is shown.

## 2. Two kinds of files

| Kind of file | How to recognise it | Result when opened |
|---|---|---|
| **Made with the extension, with embedded settings** | The file contains the block `/** BEGIN TRANSLATOR GENERATOR SPEC **` (see [Generated code reference](generated-code.md#11-the-embedded-settings-block)). | The settings are restored exactly. |
| **All others** (written by hand, from zotero/translators, or made with the extension without embedded settings) | No settings block. | The code is analysed, and known patterns are turned into settings. |

Files made with the extension without embedded settings are usually recognised completely, because the extension knows its own code. Only the random IDs of the rows then differ from the original, and the code generated again is identical.

## 3. What happens when a file is opened

1. **The header is read.** The translator ID, name, creator, target and priority are transferred to the *Translator* section.
2. **The test cases are read** and shown under *Test cases*.
3. **The settings are restored:**
   - If the file has embedded settings, they are used directly. The extension then compares the code in the file with a checksum saved when the code was generated. If the code was changed afterwards (e.g. in Scaffold or a text editor), the warning *The code was edited by hand after it was generated* is shown.
   - Otherwise the code is analysed (see [chapter 6](#6-what-is-recognised-in-hand-written-code)).
4. **The saving mode is chosen automatically:** *Generate code from the settings* for files with unchanged embedded settings, and when the settings give back exactly the same code. Otherwise *Edit the code*.
5. **Embedded settings** are on if the file already had them, and otherwise off.
6. **The project is saved** with the translator's ID. If there is already a saved project with the same ID, the extension first asks whether it should be replaced.
7. **The code as it was opened** is saved in the project, so you can go back to it.

## 4. The import message and the warnings

<img src="screenshot-import.png" alt="The import message for a hand-written translator" width="420">

After you open a file, a message at the top of the panel shows the source (e.g. “Zotero: Wikipedia” or the file name) and one of these two sentences:

- *Opened with its saved settings* (embedded settings were found).
- *Settings were recognised from the code* (the code was analysed).

The message is green when the translator was recognised completely, and orange when the file has custom code. That is not an error: the file works as before, and the panel only changes the parts it understands. **Custom code in this file** shows what it is about:

| Warning | Meaning |
|---|---|
| *The file has no valid translator header.* | The file does not start with a JSON object that can be read. |
| *This is not a web translator …* | `translatorType` lacks bit 4 (web). Import, export and search translators can be opened, but the extension can only make web translators. |
| *The code was edited by hand after it was generated.* | The checksum does not match the code. |
| *Helper functions: name, name* | The file has functions beyond `detectWeb`, `doWeb`, `getSearchResults` and `scrape`. |
| *Code outside functions (constants etc.).* | The file has variables or other code at the top level. |
| *Makes HTTP requests (API, export formats).* | The code uses `request`, `requestText`, `requestJSON`, `requestDocument` (beyond the standard pattern for list pages), `ZU.doGet`, `ZU.doPost` or `processDocuments`. |
| *Uses XPath.* | The code uses XPath that has no exact CSS equivalent. |
| *Calls import/search translators (RIS, BibTeX, DOI …).* | The code loads an import or search translator. |
| *Chooses between several item types.* | The code can make items of different types. The extension chooses the first one it finds. |
| *Type rule logic that could not be recognised.* | `getVariant`/`ITEM_TYPES` exist, but in a form that cannot be read. |
| *Detection logic that could not be recognised.* | A condition in `detectWeb` matches no known pattern. |
| *Result list logic that could not be recognised.* | `getSearchResults` exists, but without a `querySelectorAll` with a fixed selector. |
| *Field values that could not be recognised: field, field* | The fields are assigned expressions that cannot be represented, e.g. calls to helper functions, calculations or `text()` with an index. |
| *Unknown fields: field* | The code sets fields that do not exist for the item type (not as base fields either). |
| *Creator logic that could not be recognised.* | People are added in a way that does not match the known loop patterns. |
| *Tag logic that could not be recognised.* | Tags are added outside a `querySelectorAll` loop. |
| *Attachment logic that could not be recognised.* | Attachments that are not a snapshot or a file from a fixed selector. |
| *Adds notes in another form than the extension makes.* | The code adds notes in a form the extension does not recognise (see [Notes](#notes)). |
| *Settings that only apply under conditions in the code …* | The field is inside an `if` branch. The condition is shown with the field. |
| *Code that changes the finished item in other ways.* | The item is changed with something other than assignments and `push`, e.g. `delete item.abstractNote` or a function that is given the item. |
| *Syntax error: …* | The code cannot be parsed as JavaScript. No settings can be recognised. |

Close the message with ×. It is not shown again for the project, but the custom code is still marked in the sections and in the editor.

Most translators in zotero/translators have some custom code. Of the 708 that can be used on web pages, 631 have at least one part that can be changed from the panel, while 12 are recognised completely. See [Analysis of zotero/translators](analysis-of-zotero-translators.md).

## 5. Two ways to save

At the top of the *Code* section you choose what controls the file.

### Generate code from the settings above

All the code is made anew from the settings in the panel, just as for a new project. Use this when the translator was made with the extension, or when you deliberately want to rebuild it. Custom code in the file is not included, and the extension asks first.

### Edit the code

The code is the original, and the settings show the parts of it that the panel understands. This is chosen automatically for hand-written translators. You can work in two ways, and switch between them freely:

- **In the panel.** When you change a field, a person, an attachment or the like, only that value is rewritten in the code. New fields are inserted right before `item.complete()`. Comments, formatting and all other code stay as they are, character by character.
- **In the code editor.** Click **Show code**. The editor has syntax colours, search (Ctrl+F), undo (Ctrl+Z) and marks syntax errors. **Enlarge** lets it fill the whole panel. The settings above are read again as you type.

This is how the panel and the code are connected:

| In the panel | Meaning |
|---|---|
| **Line 150** below a field | Click to see the field in the code. |
| `if (isStatute)` next to the line number | The field is only set when this condition in the code is met. The same field can therefore appear several times. Change the condition in the code. |
| **Custom code** with an orange edge | Places in the code that no setting shows. The line number shows the place, and **Explain** asks Claude Code what it does. The same lines are marked in the editor. |
| *The code chooses between: …* | The code decides the item type itself, and these are the types it can choose. |
| 🔒 *Can only be changed in the code* | The code does this in a way the panel cannot rewrite. |

If a change cannot be made safely, it is not made, and a message says why: the part is controlled by custom code, there is no safe place to insert something new, or a name is taken. Make the change in the code instead.

If the code has a syntax error, the settings show the last version that worked, and they cannot be changed until the error is fixed.

**Back to the code as opened** removes all changes to the code since the file was opened.

**The header and the tests** are always controlled by the panel: translator ID, name, creator, target, priority and `lastUpdated`. Other fields in the original header (`minVersion`, `configOptions` etc.) are kept. An embedded settings block is removed, since it would no longer describe the code.

In Edge and Chrome, the preview and the tests run the code as it stands, with Zotero's engine. In Firefox, the preview is based on the settings and does not show what custom code does (see [User guide, 5.9](user-guide.md#59-preview)).

You can also edit the code of a project you made in the panel: **Show code → Edit the code**.

## 6. What is recognised in hand-written code

The code is analysed as a syntax tree (with [acorn](https://github.com/acornjs/acorn)), not by searching the text. Formatting, comments and variable names therefore do not matter. The patterns below are the ones the extension itself generates, plus common variants in hand-written translators. Variables are looked up where they are declared, so two loops or blocks that use the same variable name are not mixed up.

### Item type and base

| Pattern | Gives |
|---|---|
| `new Zotero.Item('report')` | Item type |
| `em.itemType = 'report'` (or another variable) | Item type |
| `return 'report'` in `detectWeb` | Item type (if neither of the two above exists) |
| The Embedded Metadata ID `951c027d-74ac-47d4-a107-9c3069ab7b48` in the code | *Start from Embedded Metadata* on |

If there is no item type, Web Page (`webpage`) is used.

### Type rules

Type rules are recognised when the code has the extension's form: a table `var ITEM_TYPES = { key: 'type', … }` and a function `getVariant(doc[, url])` with one `if (…) return 'key';` per rule.

| Pattern in `getVariant` | Gives |
|---|---|
| `if (/pattern/.test(url)) return 'key';` | Rule with the condition *URL matches* |
| `if (doc.querySelector('sel')) return 'key';` | Rule with the condition *Element exists* |
| `if (/pattern/i.test(<value>)) return 'key';` | Rule with the condition *Value on the page matches*; the value is recognised as a field source |
| `return 'default';` at the end | Pages without a match get the default type (`ITEM_TYPES.default`) |
| `return '';` at the end | Pages without a match are not detected; the default type is taken from `ITEM_TYPES[variant] \|\| 'type'` |

The name of the rule is the key (e.g. `nou`). Blocks such as `if (variant == 'nou') { … }` and `if (['a', 'b'].includes(variant)) { … }` give **Applies to** for the fields, people and attachments inside them.

Hand-written translators that choose the type in other ways (e.g. their own `classifyDocument()`) give the warning *Helper functions* and possibly *Chooses between several item types*.

### Detection (`detectWeb`)

The first `if` statement that returns an item type (not `'multiple'`), or that returns `ITEM_TYPES[…]`, is analysed. Conditions combined with `&&` are read one by one:

| Condition | Gives |
|---|---|
| `/pattern/.test(url)` | URL pattern |
| `url.includes('text')` | URL pattern (the text is escaped) |
| `url.indexOf('text') != -1`, `> -1` or `>= 0` | URL pattern |
| `url.match(/pattern/)`, `url.search(/pattern/)` | URL pattern |
| `doc.querySelector('selector')` | Element that must exist |
| `text(doc, 'selector')` | Element that must exist |

### List pages (`getSearchResults`)

The first `querySelectorAll('selector')` with a fixed selector in `getSearchResults` becomes **Result links**, and *List/search pages* is turned on.

### Fields

All assignments of the form `item.field = …` are recognised, whatever the item's variable is called (`item`, `newItem` or the second parameter of an `itemDone` handler). The value can be:

| Expression | Gives |
|---|---|
| `'text'`, `` `text` `` (without inserted expressions) | Fixed value |
| `url` | Page URL |
| `text(doc, 'sel')`, `innerText(doc, 'sel')` | Element on page, text |
| `attr(doc, 'sel', 'attribute')` | Element on page, attribute |
| `doc.querySelector('sel')?.href` / `.src` | Element on page, `href`/`src` |
| `doc.querySelector('sel')?.textContent` / `.innerText` | Element on page, text |
| `Array.from(doc.querySelectorAll('sel'), el => …).filter(Boolean).join('separator')` | Element on page, *all matches* |
| `getTextWithout(doc, 'sel', 'ignore')` | Element on page, text with *Ignore elements* |
| `getValueByLabel(doc, 'Label')` | Label in a fact box |
| `getJSONLD(doc, 'author.name')` | JSON-LD |
| `fillTemplate('template', { name: <expression>, … })` | Put together (template); each property becomes a part, and the expressions are recognised as for fields |
| `TABLE[x] \|\| x`, `TABLE[x] \|\| ''` (with `var TABLE = { … }` at the top of the file, only string values) | Look up in table (keep the value / empty) |
| `formatDate(x, 'nb')`, `formatDate(x, 'en')` | Write out date |
| `a \|\| b \|\| c` (where each part is a source without clean-up) | Source with fallback sources |
| `ZU.trimInternal(x)`, `ZU.trim(x)`, `x.trim()` | (no clean-up; the text is always trimmed) |
| `ZU.strToISO(x)`, also `ZU.strToISO(x) \|\| x` | Date → ISO |
| `ZU.cleanDOI(x)`, `ZU.cleanISBN(x)`, `ZU.cleanISSN(x)` | Clean DOI/ISBN/ISSN |
| `ZU.capitalizeTitle(x.toLowerCase(), true)` | Title Case |
| `(x.match(/pattern/) \|\| [])[n]` | Extract (regex) |
| `x.replace(/pattern/g, 'text')` | Replace (regex) |
| `'text' + x`, `x + 'text'` | Add prefix / suffix |
| `x \|\| ''` | (no change) |
| `a + ' ' + b`, `` `${a} (${b})` `` | Put together (template) |
| `x.slice(0, 10)`, `x.substring(0, 10)` | Extract (regex) |
| `x.split('char')[0]` | Extract (regex) |
| `ZU.xpathText(doc, '//…')`, `ZU.xpath(doc, '//…')[0]` | Element on page, when the expression has an exact CSS equivalent |
| `JSON.parse(text(doc, 'script[type="application/ld+json"]')).a.b` | JSON-LD |
| `el ? el.textContent : ''`, `if (el) item.field = el.textContent` | The source, without a condition |
| `getMeta(doc, 'DC.Title')` | What the helper function returns, when it only computes one value |
| A local variable, e.g. `let d = text(…); d = ZU.strToISO(d); item.date = d;` | Traced back to the expressions above |

`Zotero.Utilities.name` is recognised the same way as `ZU.name`. Clean-up can be nested in any order.

An assignment inside `if (/pattern/i.test(<value>)) { … }` (or `if (!/pattern/i.test(…))`) gives **Only when…** with that condition. The pattern must have the flag `i`, and the value must be a source without clean-up.

Other conditions are shown with the field, but are changed in the code.

Field names are translated between base fields and type-specific fields in Zotero's schema: `item.publisher` on a report becomes `institution`, `item.number` becomes `reportNumber` etc. With type rules, the field is checked against the types the block applies to.

Without Embedded Metadata, `item.url = url` is dropped, since the extension adds it automatically.

### People

A `push` to `item.creators` is recognised when it is inside a loop over `doc.querySelectorAll('selector')`:

| Pattern | Name format |
|---|---|
| `item.creators.push(ZU.cleanAuthor(name, 'author'))` | First Last |
| `item.creators.push(ZU.cleanAuthor(name, 'author', true))` | Last, First |
| `item.creators.push({ lastName: name, creatorType: 'author', fieldMode: 1 })` | Organisation / single field |

An inner loop over `….split(/pattern/)` gives **Split on (regex)**. `el.getAttribute('content')` on the loop variable gives **Read** = `content`. The role is taken from the second parameter or `creatorType`.

Clean-up around the name (`name = ZU.trimInternal(name).replace(…)`, or around the text of the element) gives **Clean-up of each name**. A `push` outside such a loop, with the name from a source (`let authorName = getValueByLabel(doc, 'Department')`), or in a loop over `<source>.split(/pattern/)`, gives **From: One value**.

### Tags

`item.tags.push(…)` inside a loop over `doc.querySelectorAll('selector')` gives **Tag elements**, with attribute, splitting, clean-up and *One value* in the same way as for people.

### Notes

`item.notes.push({ note: '<h2>Heading</h2><p>' + ZU.htmlSpecialChars(v).replace(/\n/g, '<br>') + '</p>' })`, as the extension makes it, gives a note with the heading and the source of `v`. Other notes give the warning *Adds notes in another form than the extension makes*.

### Attachments

| Pattern | Gives |
|---|---|
| `item.attachments.push({ title: 'Snapshot', … })` or `{ document: doc, … }` | Save snapshot on |
| `item.attachments = item.attachments.filter(… 'Snapshot' …)` (with EM) | Save snapshot off |
| A loop over `doc.querySelectorAll('sel')` with `let fileURL = link.href` (or `link.getAttribute('x')` and `new URL(…, url).href`) and `item.attachments.push({ url: fileURL, … })` | Attachment row. `break` in the loop gives *First match only*; `/pattern/i.test(fileURL)` gives the address filter |
| `push({ url: doc.querySelector('sel')?.href, mimeType: 'application/pdf', … })`, also through a variable | Attachment row, first match only |
| `title: 'Text'` | Fixed title (the standard title for the type gives an empty title) |
| `title: ZU.trimInternal(link.textContent) \|\| 'Text'` | Title from the link text, with a fallback |
| `mimeType` | Type (PDF, Word, Excel, PowerPoint, EPUB, HTML); without `mimeType`: *Other file*; `text/html` with `snapshot: false`: *Link only* |

### Migration from older versions

Files and projects from earlier versions of the extension are converted to the new format automatically when they are opened. From 0.3–0.4 (settings format 2), people and tags get *From: Every matching element* and no clean-up, and the list of notes is empty. From 0.1–0.2 (settings format 1), this is also done: the old *PDF link* becomes an attachment row (PDF, first match only, fixed title), and *Tag elements* is kept with text and without splitting. The file on disk is not changed until you download a new version.

## 7. Claude Code

The **Claude Code** section at the bottom of the panel lets Claude Code on your own computer explain, analyse and fix the code. It is optional; everything else in the extension works without it.

### Connecting

A browser extension cannot start programs. You therefore need a small program, the *bridge*, which receives the question from the panel and runs Claude Code. You need [Node.js](https://nodejs.org) 20 or newer and [Claude Code](https://code.claude.com/docs), logged in.

1. Click **Download claude-bridge.mjs** in the panel.
2. Open a terminal in the folder where the file was saved, start the bridge, and leave the window open:

   ```bash
   node claude-bridge.mjs
   ```

3. Paste the code it shows into the **Pairing code** field, and click **Connect**.

The code is the same next time, so you only need to start the bridge. `--new-token` makes a new code, `--port` changes the port, and `--claude <path>` points to Claude Code if it is not found.

The bridge has been run on Linux. It has its own support for Windows, but that has not been tried yet.

### Use

| Button | What Claude does |
|---|---|
| **Ask** | Answers what you write, or makes a change you describe. |
| **Explain** | Explains the code, or only the place where you clicked **Explain**. |
| **Analyse** | Goes through the logic the panel does not understand, and looks for errors. |
| **Fix** | Finds and fixes errors, based on the preview, failed tests and what you write. |
| **Make it editable** | Rewrites custom code to patterns the settings can show. |

**Nothing is changed until you approve it.** A suggestion is shown as a comparison between old and new code. You can turn down single parts, edit the text, and choose **Use the suggestion** or **Discard**. Afterwards, you can undo the change. The panel tells you if the suggestion has syntax errors, if parts of it did not fit the code, and if it adds web addresses the code did not have before. Claude can be wrong, so check the preview and run the tests.

### What is sent

The question goes through Claude Code to Anthropic, with your login and your subscription. It contains the code, the name and the target, the address of the page, the result from the preview, tests that failed, and the latest answers. The page's HTML is only sent when you tick the box for it. Scripts, styles and the contents of form fields are removed first, but the page can still contain personal data if you are logged in.

Claude Code is run without tools and in an empty folder, so it cannot read files or run commands on the computer. The bridge only answers on `127.0.0.1`, only with the right pairing code, and not to web pages.

## 8. Typical workflows

**Continuing on a translator you made with the extension.** Open the project under ☰, or open the file with **Open… → From file**. Continue as usual.

**Fixing a translator after the website has changed.** Open the translator from Zotero (*Translators for this page*) while you are on a page from the site. The sections with a red “0 matches” show which selectors have stopped working. Pick the elements again with ⌖, check the preview, run the tests with **Run all tests**, and download the file. The table *Selectors on the test pages* shows whether the new selectors work on all test pages. If the import message is orange, some of what needs fixing may be in custom code; see [chapter 5](#5-two-ways-to-save).

**Adding test cases to a hand-written translator.** Open the translator, go to the example pages and use **Add this page as a test**. In Edge and Chrome, the expected result is what the hand-written code gives, run with Zotero's engine.

**Finding out whether a translator still works.** Open the translator and use **Run all tests**. The tests that fail show the differences line by line. If the change is right (e.g. the website has changed a text), **Use the new result** updates the test.

**Fixing logic you don't understand.** Click **Explain** at the place, or describe the problem under *Claude Code* and choose **Fix**. Check the suggestion, use it, and run the tests.

**Using an existing translator as a template.** Open the translator, click **New ID** under *Translator*, give it a new name and target, and adapt the settings and the code.

## 9. Important about translator IDs and automatic updates

Zotero identifies translators by their translator ID, not by name or file name.

- **The same ID replaces.** If you save a changed translator with the same ID as an installed one, it replaces the installed one.
- **Automatic updates can overwrite local changes.** Translators that come from zotero/translators (`"inRepository": true`) are updated automatically by Zotero when a newer version is published. A locally changed version with the same ID is then replaced by the next update with a newer `lastUpdated`. Either submit the changes to zotero/translators, or give the translator a **New ID** and a new name if it should be a permanent, local variant.
- **A new ID makes a new translator.** The old translator is still installed in Zotero and can compete with the new one for the same pages. The priority (the lowest number wins) decides which one is used; consider deleting the old file from the `translators` folder.
