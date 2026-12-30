# User guide

**English** · [Norsk](nb/brukerveiledning.md)

This guide explains how to install and use the extension, and goes through every setting in the side panel in the order they appear. To open and develop translators that already exist, see [Editing existing translators](editing-existing.md).

## Contents

1. [Installation](#1-installation)
2. [Quick start](#2-quick-start)
3. [Overview of the side panel](#3-overview-of-the-side-panel)
4. [The element picker](#4-the-element-picker)
5. [Sections and settings](#5-sections-and-settings)
   - [5.1 Translator](#51-translator)
   - [5.2 Item type and base](#52-item-type-and-base)
   - [5.3 Fields](#53-fields)
   - [5.4 People](#54-people)
   - [5.5 Tags](#55-tags)
   - [5.6 Notes](#56-notes)
   - [5.7 Attachments](#57-attachments)
   - [5.8 Detection](#58-detection)
   - [5.9 Preview](#59-preview)
   - [5.10 Test cases](#510-test-cases)
   - [5.11 Code](#511-code)
   - [5.12 Claude Code](#512-claude-code)
6. [Projects and storage](#6-projects-and-storage)
7. [Installing and testing the translator in Zotero](#7-installing-and-testing-the-translator-in-zotero)
8. [Submitting to zotero/translators](#8-submitting-to-zoterotranslators)
9. [Language](#9-language)
10. [Permissions and privacy](#10-permissions-and-privacy)

---

## 1. Installation

The extension is not in the browser stores yet. Download the latest package for your browser from [Releases](https://github.com/sstraume97/Zotero-Translator-Generator/releases/latest), or [build it yourself](#building-from-source).

**Microsoft Edge**

1. Download `zotero-translator-generator-<version>-edge.zip` and unpack it in a folder you will keep. The extension stops working if the folder is moved or deleted.
2. Open `edge://extensions`.
3. Turn on *Developer mode* (bottom left).
4. Choose *Load unpacked* and select the folder you unpacked.

**Google Chrome**

1. Download `zotero-translator-generator-<version>-chrome.zip` and unpack it in a folder you will keep.
2. Open `chrome://extensions`.
3. Turn on *Developer mode* (top right).
4. Choose *Load unpacked* and select the folder you unpacked.

**Mozilla Firefox** (version 128 or newer)

1. Download `zotero-translator-generator-<version>-firefox.zip`. You don't need to unpack it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Choose *Load Temporary Add-on* and select the zip file.
4. The first time you open the panel on a web page, it shows the button **Grant access to web pages**. Firefox treats access to web pages as optional, and the extension does not work until you grant it.

The package is not signed by Mozilla. Firefox therefore only accepts it as a temporary add-on, which is removed when Firefox closes and must be loaded again the next time.

### Updating

Installed this way, the extension does not update itself. Download the new package, replace the contents of the folder, and click **Reload** (↻) on the extensions page. Use the same folder, and your projects are kept. Reload any open tabs as well. Check that the version number at the bottom of the panel matches the latest version in the [changelog](../CHANGELOG.md). See also [Troubleshooting](troubleshooting.md#the-extension-does-not-work-after-an-update).

### Building from source

This requires [Node.js](https://nodejs.org/) version 22.12 or newer.

```bash
git clone https://github.com/sstraume97/Zotero-Translator-Generator.git
cd Zotero-Translator-Generator
npm install
npm run build:edge      # Microsoft Edge → .output/edge-mv3
npm run build           # Google Chrome  → .output/chrome-mv3
npm run build:firefox   # Mozilla Firefox → .output/firefox-mv3
```

Load the folder as described above. In Firefox, select the file `.output/firefox-mv3/manifest.json`.

### Opening the panel

Click the extension's icon in the toolbar. In Edge and Chrome it opens as a side panel on the right, in Firefox as a sidebar. The panel always follows the active tab in the same window.

## 2. Quick start

This example makes a translator for a report page with a title, a date, a report number and authors.

1. Go to a report page on the site and open the panel. A new project is created automatically, with the site's domain as its name and a *target* that matches the domain.
2. Fill in **Your name (creator)** under *Translator*. The name is remembered for later projects.
3. Choose **Report** under *Item type*.
4. Choose **Title** in the *Add field…* list. The element picker starts automatically; click the title on the page.
5. Repeat for **Date** and **Report Number**. The date field gets the clean-up *Date → ISO* automatically.
6. If the report number contains more text than the number itself (e.g. “Report IS-3021”), choose *+ clean-up → Extract (regex)* and enter `IS-\d+`.
7. Open *People*, click **+ Add people**, and click one of the authors on the page. All authors with the same position are included.
8. Open *Detection* and click **Suggest from this page**, so that the translator only applies to report pages.
9. Check the *Preview*, and click **Add this page as a test** under *Test cases*.
10. Click **Download .js** under *Code*, and install the file in Zotero (see [chapter 7](#7-installing-and-testing-the-translator-in-zotero)).

### Example with several document types

Regjeringen.no, the website of the Norwegian government, has official reports (NOU), propositions, circulars, guidelines and news on the same site, and the meta tag `DC.Type` says what each page is. This is how to set it up:

1. Under *Item type and base*, choose **Several document types (rules)**.
2. Name the first rule “NOU”, with item type **Book**, the condition *Value on the page matches*, the source *Meta tag* `DC.Type` and the pattern `^nou$`.
3. Add more rules in the same way (e.g. “Rundskriv” → Statute with `^(rundskriv|instruks|forskrift)$`), and choose the **Default type** Web Page for pages that match no rule.
4. Add fields as usual. For fields that only apply to some types, e.g. the series “Norges offentlige utredninger”, choose the rule under **Applies to**.
5. Under *Attachments*, add one row for the main PDF (first match only) and one for the appendices (all matches, applies to NOU).

The [`examples/`](../examples/) folder has finished setups for Regjeringen.no, Stortinget (the Norwegian parliament) and Lovdata (Norwegian law). Open them with **Open… → From file**.

## 3. Overview of the side panel

**The top bar** shows the name of the project and three buttons:

| Button | Function |
|---|---|
| **New** | Creates a new, empty project based on the page you are on. The previous project is still under ☰. |
| **Open…** | Opens an existing translator from a file, from Zotero on your computer or from zotero/translators on GitHub. See [Editing existing translators](editing-existing.md). |
| **☰** | Shows saved projects, most recently changed first. Click a project to open it, or 🗑 to delete it from the extension. |

**Messages** appear below the top bar when needed:

- **Red: “Click an element on the page (Esc cancels)…”.** The element picker is active. **Cancel** stops it.
- **Orange: “The extension cannot read this page”.** Shown on pages the extension is not allowed to read, such as the browser's own pages (`edge://`, `chrome://`, `about:`), the extension stores and PDF views. The button **Grant access to web pages** asks the browser for access; this is only needed in Firefox.
- **Import message.** Shown after you open an existing translator, to explain what was recognised. Close it with ×. See [Editing existing translators](editing-existing.md#4-the-import-message-and-the-warnings).

**The sections** fold in and out when you click their headings. A badge to the right shows the status, such as the number of fields, the number of matches or what the page is detected as.

All changes are saved automatically (see [chapter 6](#6-projects-and-storage)), and the preview is updated as you type.

**The footer** shows the version number, copyright and licence (GNU AGPL, version 3 or later), with a link to the source code and the licence text. This is also where you choose the [language](#9-language).

## 4. The element picker

The element picker lets you point at elements on the page instead of writing CSS selectors yourself. Start it with the **⌖** button next to a selector field. It also starts automatically when you add a new field or a new row of people.

### Using it

| Action | Effect |
|---|---|
| Move the mouse over the page | The element under the pointer gets a red frame, and a label shows its tag, id and classes. |
| Click | Selects the marked element. The click does not follow links or activate buttons on the page. |
| **↑** (arrow up) | Moves to the parent element. Useful when the element you want is covered by an inner element. |
| **↓** (arrow down) | Moves to the first child element. |
| **Enter** | Selects the marked element (same as clicking). |
| **Esc** | Cancels without changing anything. |
| **⌖** again, or **Cancel** in the panel | Cancels. |

### Two modes

The picker works in one of two modes, depending on where you started it:

- **One element** (fields, PDF link, element that must exist). The suggested selector points to exactly the element you clicked.
- **Similar elements** (people, tags, result links). The selector is generalised to all elements of the same kind in the same area, e.g. every author in the author list. As you move the mouse, the other elements that would be included are shown with a dashed frame.

### How the selectors are made

The selectors follow the advice in zotero/translators to avoid what often changes when a website gets a new design:

1. **Stable features come first:** `id` (unless it looks auto-generated), then the attributes `itemprop`, `property`, `name`, `data-testid`, `data-test`, `role`, `rel`, `headers` and `for`, and finally up to two meaningful class names.
2. **Classes that are ignored:**
   - presentation classes from CSS frameworks: `mt-4`, `col-md-6`, `d-flex`, `text-muted`, `bg-light`, `row`, `container`, `hidden`, `active`, `js-*`, `is-*`, `has-*` and the like;
   - generated class names: `css-1x2y3z`, `sc-AxjAM`, `Title_title__a1B2c`;
   - classes with more than two digits.
3. **As short as possible:** the picker only goes as far up in the document as it must for the selector to be unique, and then tries to shorten it.
4. **Position is the last resort:** `:nth-of-type(n)` is only added when nothing else separates the element from its siblings.

### Alternatives and checking

After you pick an element, **Alternatives:** appears below the selector field: one unique and one generalised variant, each with the number of matches on the page in parentheses. Hold the mouse over an alternative to mark its matches on the page with a blue frame. Click an alternative to use it.

You can also edit every selector field by hand. While the mouse is over the field or the field has focus, all matches on the page get a blue frame, and the badge on the right shows how many there are. If the badge is red and says “0 matches”, the selector does not exist on the page you are on.

## 5. Sections and settings

### 5.1 Translator

Metadata for the translator's JSON header.

| Setting | Description | Default |
|---|---|---|
| **Name (label)** | The translator's name as shown in Zotero, and the file name when you download it (`Name.js`). The convention in zotero/translators is the name of the site or publisher, e.g. “Helsedirektoratet”. | The domain of the page the project was created from |
| **Your name (creator)** | The author of the translator. Used in the header and in the copyright line of the licence block. The value is remembered and filled in for new projects. | The last name used |
| **Target (URL regex)** | Regular expression that decides which addresses Zotero considers the translator for at all. Below the field you see ✓ *Matches this page* or ✗ *Does not match this page*. See the note below. | `^https?://(www\.)?domain\.com/` |
| **Priority** | Decides which translator Zotero chooses when several match; the lowest number wins. 100 is the standard for translators for one site. Embedded Metadata has lower priority (a higher number), so your own translator wins over EM. | 100 |
| **Translator ID** | Unique identifier (UUID) that Zotero uses to tell translators apart. Cannot be edited by hand. | A new random UUID |
| **New ID** | Gives the project a new ID. Use it when you started from an existing translator and want to make a *new*, independent translator instead of replacing the old one. The project is moved to the new ID in storage. | – |

**About target.** The target should be wide enough to cover all pages the translator should work on (both single items and lists), but no wider. The detection in [5.8](#58-detection) tells page types apart within the target. The port is included automatically if the address has one (e.g. `localhost:8765`).

**Important about the translator ID.** Zotero regards two translators with the same ID as the same translator. If you save a file with the same ID as an installed translator, it replaces the installed one. Use **New ID** if that is not what you want.

### 5.2 Item type and base

This section decides which item type the translator makes, and whether it builds on Embedded Metadata. The badge in the heading shows which type rule the page you are on matches.

<img src="screenshot-rules.png" alt="Type rules for Regjeringen.no" width="420">

#### One item type or several document types

| Choice | Use |
|---|---|
| **One item type** | All pages get the same item type, e.g. Report. Choose it in the **Item type** list, which has all 37 item types in Zotero's schema (except note, attachment and annotation). |
| **Several document types (rules)** | The site has different kinds of documents that should be saved as different item types, e.g. official reports as books and circulars as statutes. *Type rules* decide the item type for each page. |

#### Type rules

Each rule is a card with these settings:

| Setting | Description |
|---|---|
| **Name** | A descriptive name, e.g. “NOU” or “Rundskriv”. It is shown in the panel and in the “Applies to” choices, and is used in simplified form (e.g. `nou`) as a key in the generated code. |
| **Item type** | The item type for pages that match the rule. Several rules can have the same item type, e.g. NOU, proposition and report to parliament as Book, so that they can still have different fields. |
| **Condition** | How the rule recognises the pages (see below). |
| ↑ ↓ | Change the order. **The first rule that matches applies.** |
| × | Removes the rule. |

| Condition | Description | Example |
|---|---|---|
| **Value on the page matches (regex)** | A value is read from the page with the same sources as for fields (element, meta tag, label, fixed value, URL) and tested against the pattern. Upper and lower case are treated alike. | The meta tag `DC.Type` and the pattern `^(nou\|proposisjon)$` |
| **URL matches (regex)** | The address is tested against the pattern (case-sensitive). | `/Beslutninger/Lovvedtak/` |
| **Element exists** | The page has an element that matches the selector. | `.case-header` |

A card with a green frame and the badge *matches this page* is the rule for the page you are on. The badge in the section heading also shows *type rule “…”* or *default type*.

**Pages matching no rule** either **get the default type** (chosen in **Default type**, e.g. Web Page) or **are not detected**. The latter suits translators that should only work on certain document types.

When type rules are in use, fields, people and attachments get the setting **Applies to** (see [5.3](#53-fields)). Each rule is shown as a button, along with *all types* and *Default type*. With no buttons selected, the setting applies to all types.

If you go back to **One item type**, the rules are removed.

#### Embedded Metadata

| Setting | Description |
|---|---|
| **Start from Embedded Metadata (EM) and only override the fields below** | When ticked, the translator first runs Embedded Metadata on the page, and then only corrects the fields you have mapped. |

**When should you use EM?** When the page has standardised meta tags (typically `citation_title`, `citation_author`, `DC.title` and the like), EM usually gets most fields right on its own, and the translator only needs to correct what EM gets wrong or does not find. zotero/translators recommends this approach when it is possible. The panel shows a green message when the page looks suitable for EM.

With EM ticked, the behaviour changes like this:

- A mapped field overrides EM's value **only if the translator finds a value** on the page. If it finds nothing, EM's value is kept. (Fixed values always override.)
- If at least one row of people applies to the page, EM's people are replaced by yours.
- If the tag selector is filled in, EM's tags are replaced by yours.
- EM adds a snapshot and any PDF itself. If *Save snapshot of the page* is off, EM's snapshot is removed. If a PDF row under *Attachments* applies to the page, EM's PDF is removed.
- `url` is set by EM and is not added automatically.
- With type rules, the item type is set on EM before EM runs.
- Firefox's approximate preview shows only your own fields, not what EM would have found. In Edge and Chrome you see both.

**Metadata on this page (N).** A folded list of all meta tags on the page (`<meta name=…>` and `<meta property=…>`), with key and value. Technical tags such as `viewport`, `robots` and `theme-color` are left out. Choose a field in the *Use for field…* list on a row to add a mapping that reads the tag's `content`. The list also shows whether the page has JSON-LD (`<script type="application/ld+json">`). Use the source [JSON-LD](#json-ld) to read values from it.

### 5.3 Fields

Each mapping reads one value and puts it in one field of the item.

**Adding a field.** Choose a field in the **Add field…** list at the bottom of the section. The list has all fields that exist for at least one of the item types in use. The element picker starts automatically when the field is added.

**Automatic clean-up.** Some fields get a suitable clean-up when they are added:

| Field | Clean-up |
|---|---|
| `date`, `dateDecided`, `dateEnacted`, `issueDate`, `filingDate`, `accessDate` | Date → ISO |
| `DOI` | Clean DOI |
| `ISBN` | Clean ISBN |
| `ISSN` | Clean ISSN |

**Each field row** has:

- **A heading** with the field's name, its technical name and × to remove the row.
- **Source**, with settings that depend on the source (see below).
- **+ if empty, use…** (optional): fallback sources, see below.
- **Clean-up** (optional).
- **Only when…** (optional): a condition for setting the field, see below.
- **Applies to** (only with type rules).
- **Value:** the finished value on the page you are on, after fallback sources and clean-up. “(empty)” means that no value was found. If a regex pattern in a clean-up is invalid, the error is shown here in red. If the field does not apply to the type of the page you are on, it says *Does not apply to this page's type*, and the row is dimmed.

**Field names and item types.** A field is translated automatically to the right name for each item type: *title* becomes `nameOfAct` for statutes and `caseName` for cases, *date* becomes `dateEnacted` for statutes, and *publisher* becomes `institution` for reports. If one of the types the row applies to does not have the field, it says *Not a field of: … Left out there.* A row with a red frame and the text *Not a field of this item type* applies to none of the types and is left out of the code.

If the same field is mapped several times for the same type, the first row applies; the others are ignored in both the preview and the code. With type rules, on the other hand, the same field can have different rows for different types.

#### Sources

| Source | Description | Settings |
|---|---|---|
| **Element on page** | Reads text or an attribute from an HTML element. | CSS selector (with ⌖ and a match count), **Read**, **Ignore elements** and **All matches** (see below). |
| **Meta tag** | Reads `content` from a meta tag. | A list of the meta tags on the page. |
| **Label in a fact box** | Finds an element with the text (e.g. “Date”) and reads the value next to it. See below. | The text of the label. |
| **JSON-LD (schema.org)** | Reads a value from the page's JSON-LD, e.g. `headline` or `author.name`. See below. | Path, with suggestions from the page. |
| **Fixed value** | The same text on every page, e.g. publisher or place. | A text field. |
| **Page URL** | The address of the page. Useful with *Extract (regex)*, e.g. to get an ID number from the address. | – |
| **Put together (template)** | Combines several values into one text, e.g. “Lov 20. mai 2005 nr. 28 om straff”. See below. | A template and one source per part. |

**Read** (for *Element on page*) decides what is read from the element:

| Choice | Reads |
|---|---|
| **text** | The text of the element, without superfluous spaces and line breaks. |
| `href`, `src` | The link target or image source as a **complete address** (relative links are converted). |
| `content`, `datetime`, `title`, `alt`, `value` | The value of the attribute as it is in the HTML. |
| Attributes of the picked element | After a click in the element picker, other attributes of the element that hold values are added to the list, e.g. `data-doi`, `data-date` or `aria-label`. |
| **other attribute…** | Asks for the name of any attribute. |

When you pick an element, **Read** is chosen automatically: `content` for meta tags, `datetime` if the element has it (typically `<time>`), `src` for images, `href` for the `url` field when the element is a link, and otherwise text.

**Ignore elements** (only for text, not together with *All matches*): a CSS selector for elements *inside* the match that should be removed before the text is read, e.g. `h2, .read-more` to remove a heading and a “Read more” link from an abstract. Separate several selectors with commas.

**All matches, joined with** (tick box): reads all elements the selector matches, and joins the values with the separator in the field (`, ` by default). Enter `\n` for a line break, e.g. for history in *Extra* (`extra`). Empty values are skipped. When not ticked, the first match is used.

**Label in a fact box** looks for an element (`dt`, `th`, `td`, `strong`, `b`, `label`, `span` or `div`) with exactly the given text, regardless of case and of a colon at the end. The value is the text of the element right after it (`<dt>Date</dt><dd>…</dd>`, `<th>Date</th><td>…</td>`) or, if there is none, the rest of the text in the enclosing element (`<p><strong>Date:</strong> 12 March 2024</p>`). This is useful when fact boxes have no fixed classes, as on Lovdata.

#### Put together (template)

A template is a text with placeholders: `{name}` is replaced by the value of the part with that name. Text in square brackets `[ … ]` is left out when one of the values inside is empty. Spaces left over when a value is missing are removed.

This example from Lovdata makes the full title of an act:

| Part | Source and clean-up | Value |
|---|---|---|
| Template | `{type} {dato} [nr. {nr}] {tittel}` | – |
| `{type}` | Page URL → *Extract (regex)* `/(lov\|forskrift)/` → *Look up in table* (`lov = Lov`, `forskrift = Forskrift`) | “Lov” |
| `{dato}` | Label “Dato” → *Extract (regex)* `\d{4}-\d{2}-\d{2}` → *Write out date* (Norwegian) | “20. mai 2005” |
| `{nr}` | Label “Dato” → *Extract (regex)* `\d{4}-\d{2}-\d{2}-(\d+)` | “28” |
| `{tittel}` | Element `title` → *Replace* ` - Lovdata` and `^Lov\s+` with nothing | “om straff (straffeloven)” |
| **Result** | | “Lov 20. mai 2005 nr. 28 om straff (straffeloven)” |

If the act has no number, the result is “Lov 20. mai 2005 om straff (straffeloven)”, because `[nr. {nr}]` is left out.

As you write the template, a part is added for each new placeholder. Each part has its own source, fallback sources and clean-up, like a field, but a part cannot itself be a template. The names of placeholders can only contain the letters a–z, digits and `_` (write `{ar}`, not `{år}`). Parts that are no longer in the template are marked *not in the template* and can be removed with ×.

#### JSON-LD

Many websites have metadata as JSON-LD (schema.org) in a `<script type="application/ld+json">`. This source reads a value by a path with dots, e.g. `headline`, `datePublished`, `author.name` or `isPartOf.issn`. The field suggests the paths that exist on the page you are on, with an example value.

- A `@graph` with several objects is searched, and the first object where the path gives a value is used.
- Lists are followed automatically: `author.name` gives the names of all authors, separated by `; `. With *Split on* `;` under *People*, each of them becomes one person.
- JSON-LD that cannot be read is skipped.

Embedded Metadata also reads JSON-LD. The source is useful when you do not build on EM, or want to override one field.

#### Only when… (condition)

With **Only when…**, the field is only set when a value on the page matches (or does not match) a pattern. Choose the value with the same sources as elsewhere. The pattern is a regular expression where upper and lower case are treated alike.

Example from Regjeringen.no: *Short Title* is set to `og:title` (“NOU 2026: 6”) only when `DC.Title` matches ` - `, that is, when the document has a subtitle.

If the condition is not met on the page you are on, it says *The condition is not met on this page, so the field is not set.* With Embedded Metadata, EM's value is then kept. As for other fields, the first row for a field applies; a later row for the same field is not used even if the condition of the first is not met.

#### Fallback sources

**+ if empty, use…** adds a fallback source below the main source. If the main source is empty on a page, the fallback sources are tried in order, and the first one with a value is used. The clean-up applies to the result. Example: the title from `DC.Title`, fallback `og:title`, fallback `<title>`. Remove a fallback source with ×.

#### Clean-up

Add clean-up with **+ clean-up**. The steps run in order from top to bottom, and each can be removed with ×.

| Clean-up | Effect | Settings | Example |
|---|---|---|---|
| **Extract (regex)** | Keeps only the part of the value that matches the pattern. If the pattern has a group in parentheses, the first group is kept; otherwise the whole match. No match gives an empty value. | pattern | `IS-\d+` on “Report IS-3021” → “IS-3021”; `IS-(\d+)` → “3021” |
| **Replace (regex)** | Replaces all matches of the pattern. `$1` etc. in the replacement refer to groups. An empty replacement removes the match. | pattern, replacement | `\s+-\s+Helsedirektoratet$` → “” removes “- Helsedirektoratet” at the end |
| **Date → ISO** | Converts a date to `YYYY-MM-DD` (or `YYYY-MM`/`YYYY`) with Zotero's `ZU.strToISO`. If Zotero does not understand the date, the original text is kept. | – | “March 12, 2024” → “2024-03-12” |
| **Clean DOI** | Extracts a DOI (`10.xxxx/…`) from the text. | – | “doi: https://doi.org/10.1000/xyz” → “10.1000/xyz” |
| **Clean ISBN** | Extracts an ISBN-10 or ISBN-13 and removes hyphens. | – | “ISBN 978-82-8081-123-4” → “9788280811234” |
| **Clean ISSN** | Extracts an ISSN in the form `NNNN-NNNN`. | – | “ISSN 0029-2001” → “0029-2001” |
| **Title Case** | Converts the text to lower case and then to English title case with `ZU.capitalizeTitle`. For titles written in CAPITAL LETTERS; not suitable for Norwegian titles. | – | “A GUIDE TO AUTISM” → “A Guide to Autism” |
| **Add prefix** | Puts text before the value. | text | “IS ” + “3021” → “IS 3021” |
| **Add suffix** | Puts text after the value. | text | “3021” + “/2024” → “3021/2024” |
| **Look up in table** | Replaces the value with the one in a table. Values that are not in the table are kept or become empty. | the name of the table, one line per value (`value = replacement`), what happens to values that are not there | `hr` → “Norges Høyesterett” |
| **Write out date** | Writes a date with the name of the month, in Norwegian or English. Takes all date formats that *Date → ISO* understands. A date Zotero does not understand is kept. | Norwegian or English | “2005-05-20” → “20. mai 2005” / “May 20, 2005” |

The patterns are JavaScript regular expressions. You don't need to escape slashes (`/`). *Extract* and *Replace* are case-sensitive unless the pattern itself says otherwise (e.g. `[Ii]S-\d+`).

**Tables.** The lookup is case-sensitive and must match the whole value. The table becomes a variable at the top of the code, with its name in capital letters (`Courts` → `COURTS`). Edit the table in the text field; it is saved when you leave the field. Lines without `=` are skipped, and if a value occurs several times, the first one applies. Two different tables with the same name get `_2` etc. in the code.

**Tip: removing values.** If a *Replace* step gives an empty value, the field is not set. You can use this to remove known useless values, e.g. `^regjeringen\.no$` for a publisher that is only the name of the site.

### 5.4 People

Add people (authors, editors, translators etc.) with **+ Add people**. The element picker starts in *similar elements* mode, so that one click includes every author in a list. Each row is for one role; use several rows for several roles.

| Setting | Description |
|---|---|
| **Role** | The person's role, e.g. Author, Editor or Translator. The list has the roles that exist for the item types in use. |
| **From** | *Every matching element* (default): each element the selector matches gives one name (or several, with *Split on*). *One value*: the name or names come from one source, as for fields: a label in a fact box, a meta tag, JSON-LD, a template etc. |
| **Selector** | The elements that contain the names. Each match becomes one person (or several, see *Split on*). |
| **Read** | *text* (default) or an attribute: `content` for meta tags (e.g. `meta[name="DC.Creator"]`), `title`, `alt`, `aria-label`. Chosen automatically when you pick a meta tag. |
| **Source** | With *One value*: the source, with the same choices as for fields (without fallback sources). |
| **Name format** | How the name is written on the page (see the table below). |
| **Split on (regex)** | For several names in one element, e.g. “Kari Nordmann, Ola Normann and Per Hansen”. The value is split on the pattern, and each part becomes one person. Empty parts are skipped. Upper and lower case are treated alike. |
| **Clean-up of each name or tag** | Clean-up applied to each name after splitting, e.g. *Replace* to remove a title such as “Judge” before the name. The same steps as for fields. |
| **Applies to** | Only with type rules, e.g. the ministry as institutional author only for circulars. |

| Name format | Interpretation | Example |
|---|---|---|
| **First Last** | The last word is the last name, the rest the first name. | “Kari Nordmann” → Nordmann, Kari |
| **Last, First** | What comes before the comma is the last name. | “Hansen, Per” → Hansen, Per |
| **Organisation / single field** | The whole text is saved as one name (Zotero's “single field” mode). For institutions and organisations. | “Helsedirektoratet” → Helsedirektoratet |

Initials get full stops automatically (e.g. “J R Smith” → “Smith, J. R.”), and superfluous punctuation at the beginning and end is removed.

**Examples of *Split on*:**

| Text on the page | Pattern |
|---|---|
| “A. Author and B. Author” | `\band\b\|,` |
| “Smith, J.; Jones, K.” (with *Last, First*) | `;` |
| “Kari Nordmann, Ola Normann og Per Hansen” | `,\|\bog\b` |
| “Nordmann K / Normann O” | `/` |

**Examples from Lovdata and Regjeringen.no:**

| Text on the page | Settings | People |
|---|---|---|
| Fact box “Departement: Justis- og beredskapsdepartementet” | *One value*, label “Departement”, *Organisation* | Justis- og beredskapsdepartementet |
| “Dommerne Wenche Elizabeth Arntzen, Erik Thyness … og Hilde Indreberg.” | Selector `#metaField_rettsmedlemmer`, *Split on* `,\s*\|\s+og\s+`, *Replace* `^(Dommerne\|Dommer\|…)\s+` and `\.$` with nothing | Five people, first and last names |
| `DC.Description` “Innovasjons- og samskapingsutvalget ble oppnevnt …” | *One value*, meta tag `DC.Description`, *Extract (regex)* that finds “…utvalget”, *Organisation* | Innovasjons- og samskapingsutvalget |

The people found with this role are shown at the bottom of the row, and the badge on the section heading shows the total number.

### 5.5 Tags

| Setting | Description |
|---|---|
| **From** | *Every matching element* (default) or *One value* (see [People](#54-people)). |
| **Tag elements** | Selector for the elements that contain the tags (typically the links in a “Topics” or “Keywords” list, or meta tags such as `meta[name="DC.Subject"]`). Each match gives one tag, or several with *Split on*. The element picker works in *similar elements* mode. |
| **Read** | *text* (default) or an attribute (`content` for meta tags, `title`, `alt`). |
| **Split on (regex)** | Splits each value into several tags, e.g. `,` for “Work, Research, Culture”. Empty parts are skipped. |
| **Clean-up of each name or tag** | Clean-up for each tag after splitting. |

Repeated meta tags (several `<meta name="DC.Subject">`) give one tag each without *Split on*. The tags found are shown below the settings. Leave the selector empty to save no tags.

Example from Lovdata: the keywords of a court decision are text before a series of links (“Strafferett. Grovt bedrageri. Reindrift.”). With *One value*, the element `#metaField_stikkord` with *Ignore elements* `a`, and *Split on* `\.\s*`, each keyword becomes one tag.

### 5.6 Notes

Notes are saved with the item in Zotero, e.g. the references in a court decision or a table of contents. Add a note with **+ Add note**, and the element picker starts.

| Setting | Description |
|---|---|
| **Heading** | Optional heading at the top of the note. |
| **Source, fallback sources and clean-up** | As for fields, including templates, all matches and *Ignore elements*. |
| **Applies to** | Only with type rules. |

The text is put in a paragraph; characters such as `<` and `&` are shown as text, and line breaks (`\n`, e.g. from *All matches, joined with* `\n` or a *Replace* step) become line breaks in the note. An empty note is not saved. The text on the page you are on is shown at the bottom of the row.

Example from Lovdata: *Henvisninger i teksten* (references in the text) from `#metaField_henvisning`, with *Replace* `\s*\|\s*` → `\n`, gives a note with one act per line.

### 5.7 Attachments

| Setting | Description | Default |
|---|---|---|
| **Save snapshot of the page** | Saves a copy of the web page as an attachment (“Snapshot”). The page is already loaded, so nothing is downloaded again. | On |
| **Files and links** | A list of rules for files and links to attach (see below). | Empty |

The badge on the section heading shows how many attachments the page you are on gets, including the snapshot.

<img src="screenshot-files.png" alt="Attachments for NOU 2026: 6" width="420">

#### Files and links

**+ Add file or link** makes a new row and starts the element picker. Each row has these settings:

| Setting | Description |
|---|---|
| **Type** | PDF, Word, Excel, PowerPoint, EPUB, HTML, *Other file* or *Link only (no download)*. The type decides the MIME type Zotero gets, and thus how the file is handled. *Link only* saves the address as a link without downloading anything. |
| **First match only / All matches** | Whether to attach only the first matching address, or all of them. |
| **Selector** | The elements that hold the address, usually links (e.g. `a[href*="/contentassets/"]`). The badge shows how many attachments the row gives on the page you are on. |
| **Address from** | `href` (default) or `src` are read as a complete address; `content`, `data-href` and `data-url` are read as attributes and made into complete addresses based on the address of the page. Use `content` for meta tags such as `<meta name="citation_pdf_url">`. |
| **Only addresses matching (regex)** | Filters the addresses, regardless of case. **Filter on file extension** fills in a filter for the type (e.g. `\.pdf$` or `\.docx?$`). An empty filter includes all addresses. |
| **Title from link text / Fixed title** | The title is taken from the link text (e.g. “Appendix 1: Research paper”), or is always the fixed title. |
| **Title (fallback) / Fixed title** | The title used when the link has no text (or always, with a fixed title). An empty field gives the standard title for the type: “Full Text PDF”, “Word Document”, “Spreadsheet”, “Presentation”, “EPUB”, “Full Text HTML”, “Attachment” or “Link”. |
| **Applies to** | Only with type rules. |

Below the row you see the attachments it gives on the page you are on, with title and file name.

**Duplicates.** The same address is only attached once, no matter how many rows find it. The rows are handled in order from the top, so the first row that finds an address decides the title and type. This makes it possible to combine rows, e.g. like this for NOU reports on regjeringen.no:

1. PDF, *first match only*, filter `\.pdf$`: the main document.
2. PDF, *all matches*, filter `\.pdf$`, applies to NOU: all appendices (the main document is already taken).
3. Word, *first match only*, filter `\.docx$`.

zotero/translators recommends generic attachment names (“Snapshot”, “Full Text PDF”) without the name of the site. For your own use, link texts such as “Appendix 1: …” can be more informative. Whether Zotero actually downloads the files depends on the settings in Zotero.

### 5.8 Detection

Detection decides what the translator answers when Zotero asks whether it can save something from the page (the function `detectWeb`): an item type (single page), “multiple” (list page) or nothing. The badge on the heading shows what the page you are on is detected as: *detected as “Report”*, *multiple (N results)* or *not detected*.

| Setting | Description |
|---|---|
| **Item pages: URL must match (regex)** | Regular expression the address must match for the page to count as a single item. ✓ or ✗ shows whether the page you are on matches. |
| **Suggest from this page** | Makes a pattern from the address you are on: the path is kept, and the last segment is replaced by a wildcard (`\d+` if the last segment is a number, otherwise `[^/?#]+`). `/reports/guide-to-autism` becomes `/reports/[^/?#]+`. |
| **Item pages: element must exist** | Selector for an element that only exists on single pages, e.g. the article's title or the metadata box. |
| **List/search pages (multiple items)** | Turns on support for pages with several results (search results, tables of contents, archive lists). Zotero then shows a list where the user chooses which items to save, and the translator fetches each chosen page. |
| **Result links** | Selector for the links to the individual results. Each link must have both an address and text; the text is shown in Zotero's list. If you pick an element that is not a link (e.g. the whole result row), ` a` is added automatically, so that the selector points to the links inside. The first eight results are shown below the field. |

**How the settings are combined:**

| URL pattern or element set? | List pages on? | Result |
|---|---|---|
| No | No | All pages within the target count as single items. |
| Yes | No | Pages that meet *all* conditions are single items; others are not detected. |
| Yes | Yes | Single items as above; otherwise the page counts as a list page if it has result links. |
| No | Yes | Pages with result links are list pages; all others are single items. The panel shows a tip about adding a condition, because a single page with e.g. a list of related documents could otherwise be taken for a list page. |

When both a URL pattern and an element are set, both must be met.

### 5.9 Preview

Shows the result of the translator on the page you are on. In Edge and Chrome, the translator file itself is run, just as it is downloaded, with Zotero's own translation engine ([zotero/translate](https://github.com/zotero/translate) and [zotero/utilities](https://github.com/zotero/utilities)). The result is therefore the same as Zotero would have saved, with two differences: attachments are not downloaded, and `accessDate` is removed, as Zotero's test runner also does. The preview is updated automatically when the settings change, when you switch tabs and when the page is reloaded.

The engine gives more than an approximation from the settings:

- Fields from Embedded Metadata (EM) are shown together with your own.
- Zotero's own processing is included: `libraryCatalog`, `shortTitle` made from the title, removal of fields that do not exist for the item type, and Zotero's own versions of the helper functions (parsing dates, splitting names, cleaning DOI/ISBN).
- Errors that stop the item from being saved in Zotero are shown as an orange message, e.g. “No title specified for item” when the title is missing.
- With **Edit the code**, you see the result of the code as it stands, including custom code and your own helper functions.

Messages above the result:

| Message | Meaning |
|---|---|
| **The target does not match this address …** | Zotero only offers the translator on addresses that match *Target* (see [5.1](#51-translator)). The result is still shown, so you can continue working. |
| **detectWeb does not recognise this page.** | The page does not meet the conditions under *Detection* or the type rules. |
| **List page with *n* results …** | The page is a list or search page. The panel shows the results; in Zotero, the user chooses among them. |
| **Error: …** | The translator or Zotero stopped with an error. The message comes from Zotero. |
| **Debug output (*n*)** | Messages the translator writes with `Z.debug()`, and warnings from the engine. Click to show them. |

With type rules, the preview is for the type of the page you are on, and the badge in *Item type and base* shows which rule matched. Go to a page of another type to check that one.

**Firefox** has no sandbox pages for extensions, and the engine needs such a page to run translator code. There, the extension's own, approximate preview of the settings is shown instead, marked “Approximate”. It uses simplified helper functions, does not show fields from EM and cannot show what custom code does.

### 5.10 Test cases

Test cases are example pages with an expected result. They are saved at the bottom of the translator file (`testCases`) and are used by Scaffold and by the automatic tests of zotero/translators to find out when a website has changed.

| Action | Effect |
|---|---|
| **Add this page as a test** | Adds the page you are on, with the result from the preview as the expected result, cleaned as Scaffold does it. For a list page, the expected result is saved as “multiple”. The button is grey when the page is not detected or gives no item. |
| **Update test for this page** | Shown instead when the page already has a test, and replaces the expected result. |
| **Wait for scripts** | For pages that build their content with JavaScript. The test gets `defer: true`, and *Run all tests* opens the page in a background tab and waits five seconds before the translator is run. |
| × | Removes the test. |
| **Run all tests** | Runs the translator on each test page and compares with the expected result, see below. |

Test cases from a translator you have opened are kept and shown in the list.

#### Run all tests

Each test page is fetched again with a plain HTTP request, as Zotero's own test runner does, and the translator is run with Zotero's engine. The result is compared by the same rules as in Zotero: fields that do not apply to the item type, `accessDate` and the addresses of attachments are left out, tags are sorted, and differences that are only about spaces do not count. On list pages the first three results are translated, but only “multiple” is compared.

The result is shown under each test:

| Result | Meaning |
|---|---|
| ✓ **OK** | The result is as expected. |
| ✗ **Not detected** | `detectWeb` did not recognise the page. |
| ✗ **Detected as another type** | `detectWeb` gave another item type than the test expects. |
| ✗ **No items** | The translator saved nothing, often because it stopped with an error (shown after the dash). |
| ✗ **The result differs** | The item was saved, but one or more fields are different. |
| **Could not load the page: …** | The page could not be loaded, e.g. because the address is gone or the network is down. |

When the result differs, **Differences** shows a line-by-line comparison like the one in Scaffold: lines with − are the expected result, lines with + are the result now. **Use the new result** replaces the expected result with the result now. Use it when the change is right, e.g. after you have corrected a selector, or when the website has changed a text.

The badge in the section heading shows how many tests passed (e.g. *2/3*). If the settings change after a run, a message says that the results are out of date.

In Firefox, results cannot be compared because the engine is missing, but the selector check below is shown.

#### Selectors on the test pages

After a run, a table shows the number of matches for each selector on each test page, numbered as in the list of tests. The table reveals selectors that only work on the page they were picked on.

| Cell | Meaning |
|---|---|
| **0** (red) | The selector finds nothing on this page. The field is empty, or people, tags or attachments are missing. |
| **2** or more (orange) | The selector is used for one value, but finds several elements. The first one is used; check that it is the right one. |
| **–** | The selector is not used for the type of this page (**Applies to**). |
| **invalid** | The selector is not a valid CSS selector. |

With type rules, the first row shows which rule each page matched. Labels in fact boxes (the source *Label in a fact box*) are shown as `Label: …` and count as 1 when the label has a value.

### 5.11 Code

| Setting | Description | Default |
|---|---|---|
| **Generate code from the settings above** / **Edit the code** | Whether the code is made from the settings, or is edited directly while the settings only change the parts they show. Shown when the project was opened from a file, or when you have started editing the code. See [Editing existing translators](editing-existing.md#5-two-ways-to-save). | Depends on what was recognised |
| **Embed settings in the file, so it can be opened here again** | Puts the settings in a comment block in the file. The file can then be opened in the extension on any computer and edited further without loss. The block does not affect how Zotero runs the translator. Turn it off for files you submit to zotero/translators. | On for new projects |
| **Download .js** | Downloads the translator as `Name.js`. Characters that are not allowed in file names (`\ / : * ? " < > \|`) are replaced with `_`. | – |
| **Copy** | Copies the whole file to the clipboard, e.g. to paste it into Scaffold. | – |
| **Show code** / **Hide code** | Shows or hides the code. With *Edit the code* this is an editor; otherwise it shows the finished file, and the button **Edit the code** lets you switch to writing in it. | Hidden |

If the settings contain regular expressions that are not valid (in the target, URL pattern, type rules, *Split on*, clean-up or address filters), an orange warning at the top of the section lists the patterns. The file can still be downloaded, but the translator will fail in Zotero when it reaches an invalid pattern.

`lastUpdated` in the header is set to the time the code was made (UTC). Zotero uses this field to decide whether a translator is newer than the one installed.

What each setting gives in the code is described in [Generated code reference](generated-code.md).

### 5.12 Claude Code

An optional section where Claude Code on your own computer can explain, analyse and fix the code. It needs a small program next to the browser. Setup, use and what is sent are described in [Editing existing translators](editing-existing.md#7-claude-code).

## 6. Projects and storage

- Each project is saved in the extension's own storage in the browser (`storage.local`), by its translator ID. Changes are saved automatically less than half a second after you stop typing.
- The project that was last open is opened again the next time you open the panel.
- A project contains the settings, the test cases, the saving mode and, for translators you have opened, the code, the code as it was opened, and the import message.
- Saved projects are under **☰**, most recently changed first. 🗑 deletes the project from the extension after you confirm; translator files you have downloaded or installed in Zotero are not affected.
- If you open a translator with the same ID as a saved project, the extension asks whether the saved project should be replaced.
- The storage belongs to the browser profile and is not synchronised between computers. To move a project, download the file with *Embed settings in the file* on, and open it with **Open… → From file** on the other computer.
- If the extension is uninstalled, the saved projects are deleted.

## 7. Installing and testing the translator in Zotero

**Installing as a file**

1. Find Zotero's data directory: *Edit → Settings → Advanced → Files and Folders → Show Data Directory* (on macOS: *Zotero → Settings*).
2. Put the `.js` file in the subfolder `translators`.
3. Restart Zotero. Zotero Connector in the browser gets the translator from Zotero automatically.

**Testing in Scaffold**

1. Open Scaffold in Zotero: *Tools → Developer → Translator Editor*.
2. Paste the code (from **Copy**) into a new translator, or open the file you installed.
3. Enter the address of an example page in Scaffold's browser field, and run `detectWeb` and `doWeb` with the buttons in the toolbar to see exactly what Zotero saves.
4. In the *Testing* tab you can run and update the test cases, and add new ones.
5. Save in Scaffold to install the translator.

If you change the translator in Scaffold and want to continue in the extension, open the saved file with **Open…**. If the file has embedded settings, the extension tells you that the code was changed by hand (see [Editing existing translators](editing-existing.md#3-what-happens-when-a-file-is-opened)).

## 8. Submitting to zotero/translators

Translators that can be useful to others can be submitted to [zotero/translators](https://github.com/zotero/translators) as a pull request. Before you submit:

1. Turn **off** *Embed settings in the file*.
2. Check that **Name** and **Your name** are right, and that the target is no wider than necessary.
3. Add at least one test case for a single page, and one for a list page if that is supported.
4. Run the tests with **Run all tests** (or in Scaffold), and check that they all pass.
5. Follow the guidelines in zotero/translators (including `lint` and running the tests).

Files from the extension have the licence block (GNU Affero General Public License) and the header that zotero/translators requires, and are checked against their ESLint setup.

## 9. Language

The panel is available in English and Norwegian (bokmål). Choose under **Language** at the bottom of the panel. *Same as the browser* is the default: Norwegian when the browser's language is Norwegian (bokmål or nynorsk), otherwise English. Your choice is remembered. The description on the browser's extensions page always follows the browser.

The names of item types, fields and roles come from Zotero's own translations. The generated code always uses Zotero's technical (English) field names.

## 10. Permissions and privacy

| Permission | Why |
|---|---|
| Access to all web pages (`<all_urls>`) | The element picker and the preview must be able to read the page you are on. The extension only actively reads pages while the panel is open and you are working with them. The access also covers the test pages, the requests the translator makes, Zotero on `127.0.0.1:23119`, GitHub and zotero.org. |
| `storage` | Save projects, your name and the language choice locally. |
| `activeTab`, `scripting` | Start the element picker in the tab you are on, also in tabs that were open before the extension was installed, and read test pages with *Wait for scripts*. |
| `sidePanel` (Edge/Chrome) | Show the panel next to the page. |

The extension sends no data to anyone except:

- **Zotero on your own computer** (`127.0.0.1:23119`), only when you open the *Open…* dialog. The address of the page you are on is sent to find matching translators.
- **Claude Code on your own computer** (`127.0.0.1:23120`), only if you have connected it. Claude Code passes the questions on to Anthropic when you use the buttons in the section. See [what is sent](editing-existing.md#what-is-sent).
- **GitHub** (`api.github.com` and `raw.githubusercontent.com`), only when you search for or open a translator from zotero/translators.
- **The test pages and the sites the translator fetches from**, when you run tests, and when the translator itself makes requests (e.g. `requestDocument()` for another page). These are the same requests Zotero would have made.
- **zotero.org** (`www.zotero.org/repo/code/…`), only when the translator loads another translator that does not come with the extension, and Zotero is not running on the computer. Embedded Metadata and RDF come with the extension.

There is no analytics, tracking or external storage.
