# Security

**English** · [Norsk](#sikkerhet)

## Reporting a problem

Report security problems privately through [GitHub's report form](https://github.com/sstraume97/Zotero-Translator-Generator/security/advisories/new), not in a public issue. Describe what can happen, how to reproduce it, and which version and browser you used. You can write in English or Norwegian. The project is maintained in spare time, so an answer can take some days.

Only the latest version gets security fixes.

## What counts

The extension can read the pages you open, runs translator code and can talk to programs on your own computer. Problems like these are especially important:

- a web page or a translator file that can run code in the extension itself, i.e. outside the sandbox page (`public/engine.html`)
- a web page that can read saved projects or the pairing code
- a way past the protection in `claude-bridge.mjs`: the pairing code, the check of where requests come from, or Claude Code running without tools
- data sent to other places than the [user guide](docs/user-guide.md#10-permissions-and-privacy) says

Problems in Zotero or in Zotero's own code (`public/engine/zotero/`) should be reported [to Zotero](https://www.zotero.org/support/reporting_problems), but do tell us if they affect the extension.

## Sikkerhet

Meld sikkerhetsproblemer privat gjennom [GitHubs skjema](https://github.com/sstraume97/Zotero-Translator-Generator/security/advisories/new), ikke i en offentlig sak. Beskriv hva som kan skje, hvordan det gjenskapes, og hvilken versjon og nettleser du brukte. Du kan skrive på norsk eller engelsk. Prosjektet vedlikeholdes på fritiden, så det kan ta noen dager å få svar.

Bare den nyeste versjonen får sikkerhetsrettinger.

Disse problemene er særlig viktige:

- en nettside eller translatorfil som kan kjøre kode i selve utvidelsen, altså utenfor sandkassesiden (`public/engine.html`)
- en nettside som kan lese lagrede prosjekter eller tilkoblingskoden
- en vei forbi beskyttelsen i `claude-bridge.mjs`: tilkoblingskoden, kontrollen av hvor forespørsler kommer fra, eller at Claude Code kjøres uten verktøy
- data som sendes andre steder enn [brukerveiledningen](docs/nb/brukerveiledning.md#10-tillatelser-og-personvern) sier

Problemer i Zotero eller i Zoteros egen kode (`public/engine/zotero/`) meldes [til Zotero](https://www.zotero.org/support/reporting_problems), men si gjerne fra her også hvis de påvirker utvidelsen.
