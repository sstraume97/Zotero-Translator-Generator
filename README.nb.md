# Zotero Translator Generator

[English](README.md) · **Norsk**

En nettleserutvidelse (Edge, Chrome og Firefox) for å lage og redigere
[Zotero-translatorer](https://www.zotero.org/support/dev/translators) visuelt. Du velger
elementtype og klikker på tittel, forfattere, dato osv. på nettsiden, og utvidelsen skriver
en ferdig web-translator som følger konvensjonene i
[zotero/translators](https://github.com/zotero/translators).

<img src="docs/nb/screenshot-panel.png" alt="Sidepanelet" width="420">

## Installasjon

1. Last ned pakken for nettleseren din (Edge, Chrome eller Firefox) fra [Releases](https://github.com/sstraume97/Zotero-Translator-Generator/releases/latest).
2. **Edge og Chrome:** pakk den ut, åpne `edge://extensions` eller `chrome://extensions`, slå på *Utviklermodus* (*Developer mode*), velg *Last inn upakket* (*Load unpacked*) og pek på mappen.
   **Firefox:** åpne `about:debugging#/runtime/this-firefox`, velg *Load Temporary Add-on* og pek på zip-filen.
3. Klikk på utvidelsesikonet for å åpne panelet. Språket (engelsk eller norsk) velges nederst.

Mer om installasjon og oppdatering står i [brukerveiledningen](docs/nb/brukerveiledning.md#1-installasjon).

## Dokumentasjon

Grundig dokumentasjon ligger på [nettstedet](https://sstraume97.github.io/Zotero-Translator-Generator/nb/) og i [`docs/`](docs/nb/README.md):

- [Brukerveiledning](docs/nb/brukerveiledning.md): installasjon, arbeidsflyt og alle innstillinger
- [Redigere eksisterende translatorer](docs/nb/redigere-eksisterende.md)
- [Referanse for generert kode](docs/nb/generert-kode.md)
- [Feilsøking og spørsmål](docs/nb/feilsoking.md)
- [Zoteros translatorer: det som støttes](docs/nb/zotero-translatorer.md)
- [Støtte og veikart](docs/nb/stotte-og-veikart.md)
- [Analyse av zotero/translators](docs/nb/analyse-zotero-translators.md)
- [Utviklerveiledning](docs/nb/utvikling.md)
- [Bidra](docs/nb/CONTRIBUTING.md)
- [Endringslogg](docs/nb/CHANGELOG.md)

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
  ignoreres), metatagger, etiketter i faktabokser («Dato: …»), JSON-LD (schema.org), faste
  verdier og sidens adresse, med reservekilder når en verdi mangler. **Maler** setter sammen
  flere verdier, f.eks. «Lov {dato} [nr. {nr}] {tittel}». Embedded Metadata kan brukes som grunnlag.
- **Opprydding:** hent ut med regex, erstatt, dato → ISO (`ZU.strToISO`), skriv ut dato
  («20. mai 2005»), slå opp i tabell (`hr` → «Norges Høyesterett»), rens DOI/ISBN/ISSN,
  Title Case, prefiks/suffiks. Felt kan settes **bare når** en verdi passer med et mønster.
- **Personer og emneord** fra elementer, metatagger eller én verdi (etikett, mal, JSON-LD …),
  med deling på skilletegn og opprydding av hvert navn.
- **Notater**, f.eks. henvisningene i en dom.
- **Flere vedlegg:** PDF, Word, Excel, EPUB, andre filer eller bare lenker, med adressefilter,
  titler fra lenketeksten og uten duplikater.
- **Gjenkjenning** med URL-mønster og/eller element, og liste-/søkesider
  (`getSearchResults` + `Zotero.selectItems`).
- **Forhåndsvisning med Zoteros egen motor** (zotero/translate) i Edge og Chrome: den nedlastede
  filen kjøres på siden, inkludert Embedded Metadata, og resultatet er det Zotero ville lagret.
- **Testcaser** fra sidene du besøker, **Kjør alle tester** med samme sammenligning som Zoteros
  testkjører, og en **selektorsjekk** som viser antall treff for hver selektor på hver testside.
- **Kodeeditor og delvis redigering:** håndskrevne translatorer redigeres i panelet uten at noe går
  tapt. Innstillingene endrer bare delene de viser, og resten blir stående som egendefinert kode.
- **Claude Code** (valgfritt) kan forklare, analysere og rette koden. Endringer vises som forslag
  du godkjenner.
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
| håndskrevet | Koden analyseres (med [acorn](https://github.com/acornjs/acorn)), og kjente mønstre blir til innstillinger, også gjennom variabler og enkle hjelpefunksjoner. Resten (API-kall, egen logikk …) vises som egendefinert kode. |

For håndskrevne translatorer velges **«Rediger koden»** automatisk. En endring i panelet skriver
da om bare den ene verdien i koden, og alt annet står urørt. Logikk panelet ikke forstår, kan du
endre i kodeeditoren eller med hjelp fra
[Claude Code](docs/nb/redigere-eksisterende.md#7-claude-code).

<img src="docs/nb/screenshot-code.png" alt="Kodeeditoren" width="420">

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

Krever Node 22.12+.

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
    translatorFile.ts lese/skrive hele filer, innbakt spec, nytt hode rundt redigert kode
    importer.ts       eksisterende translator → spec (acorn-basert mønstergjenkjenning)
    codeLinks.ts      skriver endrede innstillinger inn i håndskrevet kode, bare der de står
    codeProject.ts    kode som redigeres direkte: åpne, lese på nytt, endre fra panelet
    xpath.ts          XPath → CSS når det finnes en nøyaktig ekvivalent
    claude.ts         spørsmål til Claude Code, og forslag fra svarene
    evaluate.ts       kjører spec mot siden (valg av elementer, treff, forhåndsvisning i Firefox)
    engine.ts         panelets side av motoren: start, kjøring, nettverk for motoren
    engineProtocol.ts meldinger mellom panelet og motoren
    robustness.ts     selektorsjekken på testsidene
    selector.ts       selektorgenerering og metatagger
    zu.ts             tilnærmede Zotero.Utilities-funksjoner (forhåndsvisning i Firefox)
    schema.ts         Zoteros skjema (src/assets/schema.json)
    sources.ts        Zotero desktop (connector-server) og GitHub
  entrypoints/
    content.ts        elementvelger, utheving, evaluering i siden
    background.ts     åpner sidepanel/sidebar
    engine-main.ts    motoren: kjører translatorer med zotero/translate i en sandkasseside
    sidepanel/        brukergrensesnittet (Preact)
tests/                vitest; kjører generert kode i et etterlignet Zotero-sandkassemiljø
public/
  engine.html         sandkassesiden for motoren (Chrome/Edge)
  claude-bridge.mjs   programmet som kobler panelet til Claude Code på egen maskin
  engine/zotero/      Zoteros kode (zotero/translate, zotero/utilities, skjema, EM og RDF)
site/                 forsiden, stilen og søket på nettstedet
src/vendor/zotero/    sammenligningen fra Zoteros testkjører (test.mjs, diff.mjs)
scripts/
  update-schema.mjs   henter nytt skjema fra zotero/zotero-schema
  update-engine.mjs   henter Zoteros motor på nytt
  lint-examples.mjs   kjører zotero/translators' ESLint på examples/
  release-notes.mjs   lager teksten til en utgivelse fra endringsloggen
  build-site.mjs      bygger nettstedet fra dokumentasjonen
  make-icons.mjs      tegner ikonene
```

Testene sjekker blant annet at den genererte koden gir *samme* element som forhåndsvisningen,
og at generering → import → generering gir byte-identisk kode. Importøren er også kjørt mot
alle 708 web-translatorene i zotero/translators uten krasj. Genererte filer går gjennom
zotero/translators' egen ESLint-oppsett uten anmerkninger.

### Oppdatere Zotero-skjemaet og motoren

```bash
npm run update-schema
npm run update-engine
```

## Begrensninger

- Firefox har ikke sandkassesider for utvidelser, så Zoteros motor kan ikke kjøre der.
  Forhåndsvisningen er da omtrentlig, og testene kan ikke sammenlignes (selektorsjekken virker).
- Sider som laster innholdet via JavaScript-API-er, eller som krever eksport i RIS/BibTeX,
  må fortsatt skrives som kode, i kodeeditoren eller med hjelp fra Claude Code.
- *Kjør alle tester* henter sidene uten JavaScript, som Zoteros testkjører. Sider som bygger
  innholdet med JavaScript, trenger *Vent på skript*.

## Bidra

Feilmeldinger, forslag og kode er velkomne, på engelsk eller norsk. Se [Bidra](docs/nb/CONTRIBUTING.md). Sikkerhetsproblemer meldes [privat](SECURITY.md).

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
- `public/engine/zotero/` og `src/vendor/zotero/` er Zoteros egen kode ([zotero/translate](https://github.com/zotero/translate), [zotero/utilities](https://github.com/zotero/utilities), og Embedded Metadata og RDF fra zotero/translators), uendret og lisensiert under AGPL-3.0 eller senere (med enkelte MIT- og W3C-lisensierte deler, se [utviklerveiledningen](docs/nb/utvikling.md#15-lisens-og-tredjepartsinnhold)). Opphavsretten tilhører Corporation for Digital Scholarship og Center for History and New Media ved George Mason University. Se `COPYING` og `VERSIONS.json` i mappen.
- Avhengighetene Preact, acorn, acorn-walk og CodeMirror er MIT-lisensiert, som er forenlig med AGPL. Lisensene følger med i pakkene (`THIRD-PARTY-LICENSES.txt`).

Zotero er et varemerke for Corporation for Digital Scholarship. Dette prosjektet er uavhengig, og er ikke tilknyttet eller godkjent av Zotero.
