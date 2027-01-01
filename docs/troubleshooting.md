# Troubleshooting and questions

**English** · [Norsk](nb/feilsoking.md)

## The panel and the page

### The panel is in the wrong language

Choose the language at the bottom of the panel. See [Language](user-guide.md#9-language).

### “The extension cannot read this page”

The browser does not allow extensions to read certain pages: the browser's own pages (`edge://`, `chrome://`, `about:`), the extension stores (Chrome Web Store, Microsoft Edge Add-ons, addons.mozilla.org), the built-in PDF viewer and pages with `file://` addresses (unless allowed in the extension's settings). Go to a regular web page.

In **Firefox**, the message is also shown the first time, because access to web pages must be granted explicitly. Click **Grant access to web pages**.

### The extension does not work after an update

The browser does not load a new version of an unpacked extension by itself. Old and new files can then be mixed, and the panel can lose contact with the page. Do this in order:

1. Check that the new package is unpacked in the same folder as the old one, or that the build finished without errors (`npm run build:edge` or similar).
2. Open `edge://extensions` (or `chrome://extensions`) and click **Reload** (↻) on Zotero Translator Generator. If there is a red **Errors** button, click it and note the message.
3. Check that the version number on the extensions page matches the latest version in the [changelog](../CHANGELOG.md). If the version is wrong, the extension points to another folder than the one you updated.
4. Close the side panel and open it again.
5. Reload the web page you are working with (F5).

The version number is also shown at the bottom of the panel. If it still shows an older version after steps 2–4, the new version has not been loaded.

In **Firefox**, a temporary add-on must be loaded again from `about:debugging` after each update.

### The panel does not show the page I am on

The panel follows the active tab in the same window and is updated when you switch tabs or when a page has finished loading. If the page has changed without being loaded again (some websites replace the content with JavaScript), reload it (F5).

### Tabs that were open before the extension was installed or updated

The extension adds itself to such tabs the first time you use the panel on them. If you still get errors, reload the page.

### The element picker does not start, or a click selects nothing

- Check that the page is not one of those mentioned above.
- Click once on the web page itself first, so that it has focus, and try again.
- Some elements are below invisible layers (e.g. a transparent overlay). Point at an element nearby and use **↑** to go to the parent element, or **↓** for the first child.
- Content in an `<iframe>` (an embedded frame from another website) cannot be picked. Open the address of the frame directly in a tab of its own.

## Selectors and values

### “0 matches” in red

The selector does not exist on the page you are on. Possible reasons:

- You are on another type of page than the one the selector was made for (e.g. a list page).
- The website has changed its HTML. Pick the element again with ⌖.
- The selector contains a class or a position that varies between pages. Pick the element again on another page and see whether you get the same selector, or choose one of the *Alternatives*.

### The selector works on one page, but not on others

Always test on several example pages. A selector that is long or contains `:nth-of-type` is often too specific. Try editing it by hand to a shorter expression with a stable class or attribute, and check the number of matches. Add more pages as test cases.

### The value contains too much text

The element contains more than the value (e.g. “Published: March 12, 2024”). Pick a more precise element with **↓**, or add *Extract (regex)* or *Replace (regex)*. *Date → ISO* usually finds the date even if there is other text around it.

### The date is not converted to ISO

In Edge and Chrome, the preview shows what Zotero's own `ZU.strToISO` gives. If the date is unchanged there, Zotero does not understand the format either. Use *Extract (regex)* before *Date → ISO* to isolate the date, or *Replace (regex)* to rewrite it. The approximate preview in Firefox understands common Norwegian and English formats (`12.03.2024`, `12. mars 2024`, `March 12, 2024`, `2024-03-12`, `mars 2024`, `2024`), but fewer than Zotero.

### The names are split wrongly

- If the names are written “Last, First”, choose that name format.
- If several names are in the same element, use *Split on (regex)*. Make sure that the separator is not also used inside the names; the comma in “Hansen, Per” cannot both separate people and separate last names from first names. Split on something else (e.g. `;`), or pick each name as an element of its own.
- Institutions should use *Organisation / single field*.

### “These regular expressions are invalid …”

One of the patterns in the target, the URL pattern, *Split on* or a clean-up cannot be parsed as a regular expression, often because a parenthesis or bracket is missing (`IS-(\d+` instead of `IS-(\d+)`). The patterns are listed in the warning under *Code*. Fix them before you download the translator. Characters with a special meaning (`. * + ? ( ) [ ] { } | ^ $ \`) must be escaped with `\` when they should be matched literally.

### The page gets the wrong item type

With type rules, the first rule that matches applies. Check in *Item type and base* which rule has the badge *matches this page*, and use ↑ to move more specific rules above more general ones. Remember that *Value on the page matches* tests the whole value when the pattern has `^` and `$`: `^nou$` matches “NOU”, but not “NOU 2026: 6”. If no rule matches, the page gets the default type (or is not detected, depending on the setting).

### A field is dimmed and says “Does not apply to this page's type”

The field is limited to other type rules under **Applies to**. This is the right behaviour; go to a page of one of those types to check the value, or choose *all types*.

### An attachment is missing

- Check that the address filter matches the address. The filter `\.pdf$` does not match addresses that end in `.pdf?download=1` or have no file extension; use e.g. `\.pdf` or `/download/`.
- The same address is only attached once. If a row above has already taken the address, it is not shown under the next one.
- With *First match only*, only the first matching address is taken.

### A field has a red frame

The field does not exist for the chosen item type, typically after the item type was changed. Remove the row or choose an item type that has the field. The row is left out of the code.

## The result in Zotero

### The preview is right, but Zotero saves something else

- In Firefox, the preview uses simplified versions of Zotero's helper functions (see the [User guide](user-guide.md#59-preview)). Run the translator in Edge, Chrome or Scaffold to see the exact result.
- The page is different when Zotero saves it. The preview uses the page as it looks in the tab; *Run all tests* fetches it again without JavaScript. If the test gives another result than the preview, the website builds its content with JavaScript; turn on *Wait for scripts* for the test.
- Another translator may have won. Check that the target matches (✓ below *Target*), and that the priority is lower (a lower number) than that of competing translators. Hold the mouse over the Zotero Connector icon to see which translator is used.
- The file has not been loaded. Check that it is in the `translators` folder, and restart Zotero.

### The preview is right, but list pages give empty items

On list pages, the translator fetches each chosen page again (`requestDocument`) and then gets the static HTML from the server. Websites that build their content with JavaScript after the page has loaded do not have the metadata in this HTML, even though you see it in the browser. Check the page source (Ctrl+U). If the metadata is not there, the translator must use the website's API, and that must be done in code. Meta tags in `<head>` are almost always in the static HTML, which is one reason to use them (or Embedded Metadata) where possible.

### “Error: No title specified for item”

Zotero does not save items without a title. The title field (or `caseName`, `nameOfAct` or the like for the type) is empty on this page. See which selector gives 0 matches, and add a fallback source if needed (**+ if empty, use…**).

### The preview stays at “Starting Zotero's engine…” or says “The engine did not start”

The engine is started in a hidden page when the panel opens, and usually takes less than a second. Reload the extension in `edge://extensions` or `chrome://extensions`, and close and open the panel. If the error persists, look in the console of the side panel (right-click in the panel → *Inspect*).

### A test fails with “Could not load the page”

The address gives an error code, requires a login, or the website blocks automatic requests. Open the address in a tab to see what happens. Pages behind a login can be tested when you are logged in in the browser, because the requests are sent with the browser's cookies.

### The translator disappeared or changed after a while

Translators with the same ID as a translator in zotero/translators are replaced when Zotero fetches updates. See [Editing existing translators](editing-existing.md#9-important-about-translator-ids-and-automatic-updates).

## Opening existing translators

### “Zotero is not running (or the connector server is off)”

Start Zotero desktop. The extension contacts Zotero at `http://127.0.0.1:23119`, the same address that Zotero Connector uses. A firewall or security software that blocks local connections can also cause this message.

### “Could not load: GitHub: HTTP 403”

GitHub allows 60 unauthenticated requests an hour per IP address. Wait a while, or download the file from [zotero/translators](https://github.com/zotero/translators) and open it with **From file**.

### The import message is orange

The file has custom code, i.e. logic that no setting shows. That is not an error: the file works as before, and the panel only changes the parts it understands. See [Editing existing translators](editing-existing.md#4-the-import-message-and-the-warnings) for what each warning means, and [chapter 5](editing-existing.md#5-two-ways-to-save) there for how the panel and the code are connected.

### “This is handled by code the settings can't change”

The panel only rewrites code it is sure about. Change the place in the code editor (**Show code**), or ask Claude Code to do it.

### The settings don't change when I write in the code

The code has a syntax error. It is shown above the editor with line and column. When it is fixed, the settings are read again.

## Claude Code

### “No answer. Is claude-bridge.mjs running, and is the port right?”

The bridge must be running in a terminal as long as you use Claude Code from the panel. Start it again with `node claude-bridge.mjs`. If you use `--port`, the panel must have the same port.

### “The pairing code is wrong”

Copy the code again from the terminal window. It only changes when you start the bridge with `--new-token`.

### “claude-bridge.mjs is running, but could not find Claude Code”

Check that the command `claude` works in a new terminal window. If the program is installed elsewhere, start the bridge with `--claude <path>`.

### “Claude Code reported an error”

The message comes from Claude Code itself, e.g. because you are not logged in or have reached a usage limit. Start `claude` in the terminal to look into it.

## Storage

### My projects are gone

Projects are saved in the browser profile. They disappear if the extension is uninstalled or if browser data for the extension is deleted. In Firefox, data for a temporary add-on can be lost when it is removed at restart. Download the files with *Embed settings in the file* on as a backup; they can be opened again with **Open… → From file**.

### Can I use the projects on another computer?

Not directly. Download the translator with embedded settings and open the file on the other computer.

## Questions

### Do I need to know JavaScript?

No, not for translators that read values directly from the page. Knowing CSS selectors and regular expressions is useful for fine-tuning. For translators that must get data from an API, read export formats (RIS, BibTeX) or handle special cases, the extension gives a starting point that you develop further in code.

### What is the difference between “target” and the URL pattern under “Detection”?

*Target* decides whether Zotero asks the translator at all; it should cover the whole site. The URL pattern under *Detection* then decides whether the page is a single item. List pages must also be within the target.

### Should I use Embedded Metadata?

Yes, when the page has `citation_*` or Dublin Core meta tags. EM handles many details (people, dates, PDFs, DOIs) robustly, and the translator only needs to correct what is missing. The panel shows a green message when the page looks suitable.

### What licence do the translators I make have?

The translators get Zotero's standard licence block (GNU Affero General Public License, version 3 or later), which zotero/translators requires. The extension itself has the same licence.
