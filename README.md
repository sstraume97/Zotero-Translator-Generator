# Zotero Translator Generator

En nettleserutvidelse (Edge, Chrome og Firefox) for å lage og redigere
[Zotero-translatorer](https://www.zotero.org/support/dev/translators) visuelt. Du velger
elementtype og klikker på tittel, forfattere, dato osv. på nettsiden, og utvidelsen skriver
en ferdig web-translator som følger konvensjonene i
[zotero/translators](https://github.com/zotero/translators).

![Sidepanelet](docs/screenshot-panel.png)

## Dokumentasjon

Grundig dokumentasjon ligger i [`docs/`](docs/README.md):

- [Brukerveiledning](docs/brukerveiledning.md): installasjon, arbeidsflyt og alle innstillinger
- [Redigere eksisterende translatorer](docs/redigere-eksisterende.md)
- [Referanse for generert kode](docs/generert-kode.md)
- [Feilsøking og spørsmål](docs/feilsoking.md)
- [Zoteros translatorer: det som støttes](docs/zotero-translatorer.md)
- [Støtte og veikart](docs/stotte-og-veikart.md)
- [Utviklerveiledning](docs/utvikling.md)
- [Endringslogg](CHANGELOG.md)

## Hva den gjør

- **Velg metadata på siden.** Elementvelgeren lager robuste CSS-selektorer, og unngår
  presentasjonsklasser og genererte klassenavn (`css-1x2y3z`, `mt-4` …), slik
  [Zoteros retningslinjer](https://github.com/zotero/translators/blob/master/AGENTS.md) anbefaler.
  For lister (forfattere, emneord, treff-lenker) generaliseres valget til alle like elementer.
- **Flere dokumenttyper på samme nettsted.** Typeregler velger elementtype per side ut fra
  adressen, et element eller en verdi (f.eks. `DC.Type` = «NOU» → Bok, «Rundskriv» → Statutt).
  Felt, personer og vedlegg kan begrenses til bestemte typer, og feltnavn oversettes per type.
- **Alle elementtyper og felt fra Zoteros skjema**, med norske eller engelske navn.
- **Kilder:** elementer (tekst eller attributt, første eller alle treff, med elementer som
  ignoreres), metatagger, etiketter i faktabokser («Dato: …»), faste verdier og sidens adresse,
  med reservekilder når en verdi mangler. Embedded Metadata kan brukes som grunnlag.
- **Opprydding:** hent ut med regex, erstatt, dato → ISO (`ZU.strToISO`), rens DOI/ISBN/ISSN,
  Title Case, prefiks/suffiks.
- **Personer og emneord** fra elementer eller metatagger, med deling på skilletegn.
- **Flere vedlegg:** PDF, Word, Excel, EPUB, andre filer eller bare lenker, med adressefilter,
  titler fra lenketeksten og uten duplikater.
- **Gjenkjenning** med URL-mønster og/eller element, og liste-/søkesider
  (`getSearchResults` + `Zotero.selectItems`).
- **Forhåndsvisning** av elementet mens du jobber, og **testcaser** fra sidene du besøker.
- **Kode** som følger malen `.bin/templates/web.js` med riktig JSON-hode, lisensblokk og
  `testCases`, og som går gjennom zotero/translators' lint. Den kan lastes ned som `.js` eller kopieres.

Mappen [`examples/`](examples/) har ferdige oppsett for Regjeringen.no, Stortinget og Lovdata.

## Redigere eksisterende translatorer

Under **Åpne…** kan du hente en translator fra:

- **en fil** på maskinen,
- **Zotero på denne maskinen.** Utvidelsen spør Zotero desktop (via connector-serveren på
  `127.0.0.1:23119`, samme som Zotero Connector) hvilke translatorer som passer med siden du
  står på, eller søker blant alle installerte,
- **zotero/translators på GitHub.**

Hva som skjer videre, avhenger av filen:

| Filen er … | Resultat |
|---|---|
| laget med denne utvidelsen (med innbakte innstillinger) | Åpnes nøyaktig slik du forlot den. Er koden redigert for hånd i ettertid, får du beskjed. |
| håndskrevet | Koden analyseres (med [acorn](https://github.com/acornjs/acorn)), og kjente mønstre blir til innstillinger: `text()`/`attr()`, Embedded Metadata, forfatterløkker, `getSearchResults`, `detectWeb`-betingelser. Det som ikke kan representeres (API-kall, XPath, hjelpefunksjoner …), listes opp. |

For håndskrevne translatorer velges **«Behold den opprinnelige koden»** automatisk. Da
oppdateres bare hodet (navn, target, prioritet, `lastUpdated`) og testcasene, og koden står
urørt. Du kan bytte til å generere koden på nytt fra innstillingene hvis du vil.

Prosjektene lagres i utvidelsen (☰), så du kan fortsette senere. Med **«Bak inn
innstillingene i filen»** legges innstillingene i en kommentarblokk i `.js`-filen, slik at
filen kan åpnes igjen hvor som helst. Slå dette av for filer du sender inn til
zotero/translators.

## Installere translatoren i Zotero

Legg `.js`-filen i mappen `translators` i Zoteros datamappe og start Zotero på nytt, eller
lim den inn i [Scaffold](https://www.zotero.org/support/dev/translators/scaffold)
(*Verktøy → Utvikler → Translator Editor*) for å teste og lagre den. Scaffold er også stedet
å kjøre og oppdatere testene før du sender inn en translator.

## Utvikling

Krever Node 20+.

```bash
npm install
npm run dev            # Chrome med automatisk omlasting
npm run build:edge     # → .output/edge-mv3
npm run build          # → .output/chrome-mv3
npm run build:firefox  # → .output/firefox-mv3
npm test               # enhetstester (vitest)
npm run compile        # typesjekk
```

Laste inn en utviklingsversjon:

- **Edge:** `edge://extensions` → slå på *Utviklermodus* → *Last inn upakket* → velg `.output/edge-mv3`.
- **Chrome:** `chrome://extensions` → *Developer mode* → *Load unpacked* → `.output/chrome-mv3`.
- **Firefox:** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* →
  `.output/firefox-mv3/manifest.json`. Firefox krever at du gir tilgang til nettsider
  første gang (knappen vises i panelet).

Klikk på utvidelsesikonet for å åpne sidepanelet (sidebar i Firefox).

### Struktur

```
src/
  lib/
    model.ts          TranslatorSpec – alt brukeren stiller inn
    generator.ts      spec → translator-kode (header, detectWeb, getSearchResults, doWeb, scrape, testCases)
    translatorFile.ts lese/skrive hele filer, innbakt spec, «behold koden»-modus
    importer.ts       eksisterende translator → spec (acorn-basert mønstergjenkjenning)
    evaluate.ts       kjører spec mot siden for forhåndsvisning (samme semantikk som koden)
    selector.ts       selektorgenerering og metatagger
    zu.ts             tilnærmede Zotero.Utilities-funksjoner for forhåndsvisning
    schema.ts         Zoteros skjema (src/assets/schema.json)
    sources.ts        Zotero desktop (connector-server) og GitHub
  entrypoints/
    content.ts        elementvelger, utheving, evaluering i siden
    background.ts     åpner sidepanel/sidebar
    sidepanel/        brukergrensesnittet (Preact)
tests/                vitest; kjører generert kode i et etterlignet Zotero-sandkassemiljø
scripts/
  update-schema.mjs   henter nytt skjema fra zotero/zotero-schema
  make-icons.mjs      tegner ikonene
```

Testene sjekker blant annet at den genererte koden gir *samme* element som forhåndsvisningen,
og at generering → import → generering gir byte-identisk kode. Importøren er også kjørt mot
alle ~700 web-translatorene i zotero/translators uten krasj. Genererte filer går gjennom
zotero/translators' egen ESLint-oppsett uten anmerkninger.

### Oppdatere Zotero-skjemaet

```bash
npm run update-schema
```

## Begrensninger

- Forhåndsvisningen er omtrentlig. Zotero bruker sine egne hjelpefunksjoner, og felt som
  Embedded Metadata fyller inn, vises ikke. Kjør alltid testene i Scaffold før innsending.
- Sider som laster innholdet via JavaScript-API-er, eller som krever eksport i RIS/BibTeX,
  må fortsatt skrives for hånd. Da gir verktøyet et godt utgangspunkt.
- Testcaser laget med Embedded Metadata som grunnlag er ufullstendige og bør genereres på nytt
  i Scaffold.

## Kilder

- [Zotero: Translators](https://www.zotero.org/support/dev/translators) og
  [Writing Translator Code](https://www.zotero.org/support/dev/translators/coding)
- [zotero/translators](https://github.com/zotero/translators) (mal, header- og testformat, lint)
- [zotero/zotero-docs](https://github.com/zotero/zotero-docs/tree/main/content/dev)
- [zotero/translate](https://github.com/zotero/translate)
- [Scaffold](https://www.zotero.org/support/dev/translators/scaffold)
- [Exposing metadata](https://www.zotero.org/support/dev/exposing_metadata)
- [Citoid: Creating Zotero translators](https://www.mediawiki.org/wiki/Citoid/Creating_Zotero_translators)

## Lisens

Copyright © 2026 Sondre Bogen-Straume.

Utvidelsen er fri programvare, lisensiert under [GNU Affero General Public License, versjon 3 eller senere](LICENSE) (AGPL-3.0-or-later), samme lisens som Zotero. Programmet gis uten noen form for garanti; se lisensen for detaljer.

- Translatorer du lager med utvidelsen, får Zoteros standard lisensblokk med samme lisens, slik zotero/translators krever.
- `src/assets/schema.json` er et utdrag av [zotero/zotero-schema](https://github.com/zotero/zotero-schema), som Zotero publiserer for bruk i tredjepartsapplikasjoner.
- Avhengighetene Preact, acorn og acorn-walk er MIT-lisensiert, som er forenlig med AGPL.
