# Utviklerveiledning

Dette dokumentet beskriver hvordan utvidelsen er bygd opp, og hvordan den videreutvikles og testes.

## Innhold

1. [Teknologi](#1-teknologi)
2. [Kom i gang](#2-kom-i-gang)
3. [Arkitektur](#3-arkitektur)
4. [Moduler](#4-moduler)
5. [Datamodellen](#5-datamodellen)
6. [Meldinger mellom panel og side](#6-meldinger-mellom-panel-og-side)
7. [Lagring](#7-lagring)
8. [Zotero og GitHub](#8-zotero-og-github)
9. [Tester](#9-tester)
10. [Skript](#10-skript)
11. [Bygge og publisere](#11-bygge-og-publisere)
12. [Versjoner og utgivelser](#12-versjoner-og-utgivelser)
13. [Oppskrifter for vanlige endringer](#13-oppskrifter-for-vanlige-endringer)
14. [Konvensjoner](#14-konvensjoner)
15. [Lisens og tredjepartsinnhold](#15-lisens-og-tredjepartsinnhold)

---

## 1. Teknologi

| Del | Valg | Merknad |
|---|---|---|
| Rammeverk for utvidelsen | [WXT](https://wxt.dev) 0.21 | Bygger Chrome, Edge og Firefox (Manifest V3) fra samme kode. Oversetter `sidepanel` til `side_panel` (Chromium) og `sidebar_action` (Firefox). |
| Byggeverktøy | Vite 8 (via WXT) | JSX transformeres av oxc etter innstillingene i `tsconfig.json`. |
| Språk | TypeScript 5.9 | `noUncheckedIndexedAccess` er slått av. |
| Brukergrensesnitt | [Preact](https://preactjs.com) 10 | Ingen tilstandsbibliotek; tilstanden ligger i `App.tsx`. |
| JavaScript-parser | [acorn](https://github.com/acornjs/acorn) og acorn-walk | Brukes av importøren. |
| Tester | [Vitest](https://vitest.dev) 5 og [happy-dom](https://github.com/capricorn86/happy-dom) | happy-dom gir DOM i Node. |

## 2. Kom i gang

```bash
npm install          # kjører også «wxt prepare», som genererer .wxt/ med typer
npm run dev          # Chrome med automatisk omlasting
npm run dev:firefox  # Firefox med automatisk omlasting
npm test             # enhetstester
npm run compile      # typesjekk (tsc --noEmit)
```

`npm run dev` starter en egen nettleserprofil med utvidelsen lastet inn. Endringer i panelet lastes automatisk; endringer i innholdsskriptet krever at siden lastes på nytt.

## 3. Arkitektur

```
┌──────────────── Nettleserfane ────────────────┐     ┌──────────── Sidepanel ────────────┐
│  content.ts (innholdsskript)                   │     │  sidepanel/App.tsx (Preact)        │
│  - Picker: elementvelger                       │◄────┤  - innstillinger (TranslatorSpec)  │
│  - Highlighter: markering av treff             │ msg │  - forhåndsvisning, tester, kode   │
│  - evaluate(): kjører spec mot siden           ├────►│  - OpenDialog: fil/Zotero/GitHub   │
│  - metaTags(): metatagger                      │     │  - store.ts: prosjekter            │
└────────────────────────────────────────────────┘     └──────┬──────────────┬─────────────┘
                                                              │              │
                                        storage.local ◄───────┘              │ fetch
                                                                             ▼
                                              Zotero (127.0.0.1:23119) / GitHub
background.ts: åpner panelet når ikonet klikkes.
```

Delt logikk ligger i `src/lib/` og er uavhengig av nettleser-API-ene, slik at den kan testes i Node:

```
                    ┌──────────► generator.ts ──► translatorFile.ts ──► .js-fil
TranslatorSpec ─────┤
 (model.ts)         └──────────► evaluate.ts  ──► forhåndsvisning / testcaser
        ▲
        └── importer.ts ◄── translatorFile.ts ◄── eksisterende .js-fil
```

Et sentralt prinsipp er at **`generator.ts` og `evaluate.ts` har samme semantikk**: koden som genereres, skal gi samme element som forhåndsvisningen. Testene kontrollerer dette ved å kjøre den genererte koden og sammenligne. Endres det ene, må det andre endres tilsvarende.

## 4. Moduler

### `src/lib/model.ts`

Datamodellen (se [kapittel 5](#5-datamodellen)) og små hjelpefunksjoner.

| Eksport | Beskrivelse |
|---|---|
| `TranslatorSpec` og deltyper | Alle innstillinger. |
| `EM_TRANSLATOR_ID` | ID-en til Embedded Metadata. |
| `newSpec(pageUrl?, creator?)` | Nytt, tomt oppsett. Navn fra domenet, target fra `targetFromUrl`, ny UUID. |
| `targetFromUrl(url)` | `^https?://(www\.)?domene/`, med port hvis adressen har en. |
| `labelFromUrl(url)` | Domenet uten `www.`. |
| `escapeRegex(s)` | Escaper regex-metategn (ikke `/`). |
| `uid()`, `uuid()` | Kort rad-ID / UUID v4. |

### `src/lib/generator.ts`

Lager kildekoden.

| Eksport | Beskrivelse |
|---|---|
| `generateTranslator(spec, { itemFields, tests?, now? })` | Hele filen uten innstillingsblokk. `itemFields` er feltene for elementtypen (fra `schema.ts`); felt utenfor listen utelates. |
| `fieldLines(mapping, guard)` | Kodelinjene for ett felt. `guard = true` gir `if (x) item.f = x;` (EM-modus). |
| `creatorLines(mapping)` | Løkken for én personrad. |
| `sourceExpr(source)` | Uttrykket for en kilde. |
| `isAtomic(expr)` | Om et uttrykk kan få `.metode()` uten parentes. |
| `header(spec, lastUpdated)` | Hodeobjektet. |
| `testCasesBlock(tests)`, `normalizeTestItem(item)` | Testblokken med feltrekkefølge som i zotero/translators. |
| `formatZoteroDate(date?)` | `ÅÅÅÅ-MM-DD TT:MM:SS` i UTC. |
| `fileName(spec)` | Filnavn med ulovlige tegn erstattet. |
| `q(s)`, `re(pattern, flags?)` | Streng- og regex-literaler med escaping. |

### `src/lib/translatorFile.ts`

Lesing og skriving av hele filer.

| Eksport | Beskrivelse |
|---|---|
| `parseTranslatorFile(raw)` | Deler en fil i `header`, `code`, `testCases` og `embedded` (innstillingsblokken, fjernet fra `code`). Hodet finnes med samme regex som zotero/translators' verktøy. |
| `buildGeneratedFile(spec, { embedSpec, ...GenerateOptions })` | Generert fil, eventuelt med innstillingsblokk og kontrollsum. |
| `buildPreservedFile(original, spec, tests, now?)` | Modusen *Behold den opprinnelige koden*: nytt hode og nye tester, koden uendret. |
| `codeWasEdited(parsed)` | Sammenligner kontrollsummen i blokken med koden. |
| `codeBody(code)`, `hash(s)` | Koden etter lisensblokken, normalisert; FNV-1a. |

### `src/lib/importer.ts`

| Eksport | Beskrivelse |
|---|---|
| `importTranslator(raw)` | Returnerer `{ spec, parsed, origin, warnings, complete }`. `origin` er `'embedded'` eller `'parsed'`; `complete` er sann når ingenting gikk tapt. |
| `parseValue(node, vars)` | Gjenkjenner et verdiuttrykk (AST-node) som kilde + oppryddinger. |

Analysen bruker acorn-walk i to runder per funksjon: først samles lokale variabler (inkludert `x = f(x)`-kjeder, som substitueres) og navnet på elementet i `itemDone`-håndterere; deretter gjenkjennes tilordninger og `push`-kall med forfedre (for å finne omsluttende løkker). Advarsler har formen `nøkkel` eller `nøkkel:detalj` og oversettes i `i18n.ts` (`describeWarnings`). Hele listen over mønstre står i [Redigere eksisterende translatorer](redigere-eksisterende.md#6-hva-som-gjenkjennes-i-håndskrevet-kode).

### `src/lib/evaluate.ts`

| Eksport | Beskrivelse |
|---|---|
| `evaluate(spec, doc, url, itemFields)` | Returnerer `Evaluation`: `detected`, `item` (i testcaseformat), resultat per felt (`value`, `matches`, `error`), treff per personrad, antall emneord, PDF-adresse og treffliste. |
| `readSource`, `applyTransform`, `evaluateField`, `searchResults`, `countMatches` | Delene av evalueringen. |

Kjøres i innholdsskriptet, altså i sidens DOM. Ugyldige selektorer gir ingen treff, og ugyldige regex-mønstre i gjenkjenning eller *Del på* behandles som ikke oppfylt eller ikke satt. En ugyldig regex i en opprydding gir en feilmelding i feltets resultat (`error`), som panelet viser i rødt. Ingen av delene kaster unntak ut av `evaluate`.

### `src/lib/zu.ts`

Forenklede utgaver av `trimInternal`, `cleanAuthor`, `strToISO`, `cleanDOI`, `cleanISBN`, `cleanISSN` og `capitalizeTitle` for forhåndsvisningen. De er skrevet fra bunnen av. `strToISO` forstår norske og engelske månedsnavn. Siden utvidelsen har samme lisens som Zotero (AGPL-3.0 eller senere), kan kode fra [zotero/utilities](https://github.com/zotero/utilities) tas inn med kildehenvisning dersom det blir behov for en mer nøyaktig forhåndsvisning.

### `src/lib/selector.ts`

| Eksport | Beskrivelse |
|---|---|
| `candidates(el)` | Entydig og generalisert selektor med antall treff. |
| `uniqueSelector(el)` | Går oppover fra elementet til selektoren er entydig; legger til `:nth-of-type` bare ved behov; forkorter til slutt (`simplify`). |
| `similarSelector(el)` | Elementets egen beskrivelse, avgrenset av nærmeste forelder med stabilt kjennetegn (inntil seks nivåer opp). |
| `describe(el)` | Selektorfragment for ett element: stabil `id` → stabile attributter → inntil to stabile klasser → tagg. |
| `isStableClass(c)`, `isStableId(id)` | Filtrene for presentasjonsklasser og genererte navn. |
| `metaTags(doc)`, `looksLikeEMSource(tags)` | Metatagger på siden; om de ligner kilder Embedded Metadata forstår. |

### `src/lib/schema.ts` og `src/assets/schema.json`

Et nedkortet utdrag av Zoteros skjema (elementtyper, felt, basisfelt, roller, samt navn på norsk og engelsk).

| Eksport | Beskrivelse |
|---|---|
| `itemTypes()` | Elementtyper sortert etter navn i valgt språk. |
| `fieldsFor(type)`, `creatorTypesFor(type)` | Felt og roller for en type, i Zoteros rekkefølge. |
| `resolveField(type, field)` | Oversetter mellom basisfelt og typespesifikke felt (`publisher` ↔ `institution`). |
| `fieldLabel`, `itemTypeLabel`, `creatorTypeLabel`, `setSchemaLocale` | Navn i valgt språk. |

### `src/lib/sources.ts`

Klienten for Zotero og GitHub, se [kapittel 8](#8-zotero-og-github).

### `src/lib/i18n.ts`

Alle tekster i grensesnittet, på engelsk (`en`) og norsk bokmål (`nb`). `nb` er typet mot `en`, så TypeScript avviser manglende nøkler. `t` er en proxy som slår opp i valgt språk; `setLanguage` kalles i `main.tsx`.

### `src/lib/messages.ts`

Typer for meldingene mellom panel og innholdsskript.

### `src/entrypoints/`

| Fil | Beskrivelse |
|---|---|
| `background.ts` | Chromium: `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`. Firefox: `sidebarAction.toggle()` ved klikk på ikonet. |
| `content.ts` | Innholdsskriptet. Registreres for `<all_urls>`, og injiseres i tillegg ved behov med `scripting.executeScript`. En global markør hindrer dobbel initialisering. Overlegget ligger i en shadow root (`#ztg-overlay-host`), slik at sidens CSS ikke påvirker det. |
| `sidepanel/App.tsx` | Hovedkomponenten: tilstand, fanesporing, evaluering, elementvelger og seksjonene Translator, Elementtype, Emneord, Vedlegg, Gjenkjenning, Forhåndsvisning, Testcaser og Kode. |
| `sidepanel/mapping.tsx` | Seksjonene Felt og Personer, oppryddingene og standardvalg for oppryddinger og attributter. |
| `sidepanel/OpenDialog.tsx` | Dialogen *Åpne…*. |
| `sidepanel/components.tsx` | `Section`, `Field`, `Count`, `SelectorInput`, `Alternatives`. |
| `sidepanel/tab.ts` | Kommunikasjon med fanen: `activeTab`, `ensureContent`, `pick`, `evaluateSpec`, `pageInfo`, `highlight`. |
| `sidepanel/store.ts` | Prosjektlagring. |
| `sidepanel/style.css` | Stiler med lyst og mørkt tema (`prefers-color-scheme`). |

## 5. Datamodellen

```ts
interface TranslatorSpec {
  version: 1;
  meta: { translatorID; label; creator; target; priority };
  itemType: string;
  useEM: boolean;
  detection: { urlPattern: string; selector: string };
  fields: FieldMapping[];
  creators: CreatorMapping[];
  tagSelector: string;
  attachments: { snapshot: boolean; pdfSelector: string };
  multiple: { enabled: boolean; rowSelector: string };
  testUrls: string[];
}

interface FieldMapping { id; field; source: ValueSource; transforms: Transform[] }

type ValueSource =
  | { kind: 'selector'; selector: string; attribute: string }   // '' = tekst
  | { kind: 'constant'; value: string }
  | { kind: 'url' };

type Transform =
  | { kind: 'regex'; pattern } | { kind: 'replace'; pattern; replacement }
  | { kind: 'date' } | { kind: 'doi' } | { kind: 'isbn' } | { kind: 'issn' }
  | { kind: 'titleCase' } | { kind: 'prefix'; value } | { kind: 'suffix'; value };

interface CreatorMapping { id; creatorType; selector; split; nameFormat: 'firstLast' | 'lastFirst' | 'single' }
```

Kilden *Metatagg* i grensesnittet er ingen egen type, men en `selector`-kilde med selektor som begynner på `meta[` og attributtet `content`.

Endres modellen på en måte som ikke er bakoverkompatibel, må `version` økes, og `importTranslator` og lagrede prosjekter må kunne lese den gamle formen.

## 6. Meldinger mellom panel og side

Panelet sender meldinger til innholdsskriptet med `tabs.sendMessage` (`PanelToContent`):

| Melding | Svar | Formål |
|---|---|---|
| `{ type: 'ping' }` | `'pong'` | Om innholdsskriptet kjører. |
| `{ type: 'pageInfo' }` | `PageInfo` | Adresse, tittel, metatagger, om siden egner seg for EM, om den har JSON-LD. |
| `{ type: 'evaluate', spec, itemFields }` | `Evaluation` eller `{ error }` | Forhåndsvisning. |
| `{ type: 'highlight', selector }` | `true` | Markerer treff med blå ramme; tom selektor fjerner markeringen. |
| `{ type: 'pick', requestId, mode }` | `true` | Starter elementvelgeren (`mode`: `'single'` eller `'similar'`). |
| `{ type: 'cancelPick' }` | `true` | Avbryter elementvelgeren. |

Resultatet av elementvelgeren kommer tilbake som egen melding med `runtime.sendMessage` (`ContentToPanel`), fordi brukeren kan bruke lang tid:

| Melding | Innhold |
|---|---|
| `{ type: 'picked', requestId, candidates, attributes, text, tag }` | Selektorforslag, verdibærende attributter, tekst (inntil 300 tegn) og tagg. |
| `{ type: 'pickCancelled', requestId }` | Brukeren trykket Esc. |

`requestId` knytter svaret til riktig forespørsel; bare én velger kan være aktiv om gangen.

**Hvilken fane.** `activeTab()` bruker den aktive fanen i panelets eget vindu (`currentWindow`). Er det utvidelsens egen side (panelet åpnet som vanlig fane, f.eks. i tester), brukes den sist brukte aktive nettsidefanen i et vanlig vindu.

**Oppdatering.** Panelet lytter på `tabs.onActivated` og `tabs.onUpdated` og henter sideinformasjon på nytt. Evalueringen kjøres med 200 ms forsinkelse etter hver endring.

## 7. Lagring

`browser.storage.local`:

| Nøkkel | Innhold |
|---|---|
| `projects` | `Record<translatorID, Project>` |
| `currentId` | ID-en til prosjektet som sist var åpent |
| `creatorName` | Sist brukte navn i *Ditt navn* |

```ts
interface Project {
  spec: TranslatorSpec;
  tests: TestCase[];
  original?: string;                    // opprinnelig fil, for «behold koden»
  importInfo?: { origin; warnings; complete; source };
  output: { mode: 'generate' | 'preserve'; embedSpec: boolean };
  updatedAt: number;
}
```

Lagringen skjer 400 ms etter siste endring. Oppdateringer som kommer etter en `await` (f.eks. elementvelgeren), leser siste tilstand fra en ref (`projectRef`), slik at samtidige endringer ikke går tapt.

## 8. Zotero og GitHub

### Zotero desktop

Zotero har en lokal HTTP-server for Zotero Connector på `http://127.0.0.1:23119`. Zotero avviser forespørsler fra nettlesere som mangler hodet `X-Zotero-Connector-API-Version`; utvidelsen sender versjon 3, som Zotero Connector. Alle kall er `POST` med JSON.

| Endepunkt | Kropp | Svar | Tidsgrense |
|---|---|---|---|
| `/connector/ping` | `{}` | 200 | 1,5 s |
| `/connector/getTranslators` | `{}` eller `{ url }` | Liste med metadata (`translatorID`, `label`, `creator`, `target`, `translatorType`, `priority`, `lastUpdated` …). Med `url`: bare translatorer som passer med adressen. | 15 s |
| `/connector/getTranslatorCode` | `{ translatorID }` | Translatorens kode (JavaScript). | 15 s |

Returnerer `getTranslatorCode` koden uten JSON-hode, bygger utvidelsen hodet fra metadataene. Bare web-translatorer (bit 4 i `translatorType`) vises.

### GitHub

| Adresse | Formål |
|---|---|
| `https://api.github.com/repos/zotero/translators/contents/` | Fillisten (én forespørsel, bufres i minnet så lenge panelet er åpent). Grense: 60 uautentiserte forespørsler i timen. |
| `https://raw.githubusercontent.com/zotero/translators/master/<fil>` | Innholdet i en fil. |

Begge er dekket av vertstillatelsen `<all_urls>`, og utvidelsessider er unntatt fra CORS når de har vertstillatelse.

## 9. Tester

```bash
npm test
```

| Fil | Dekker |
|---|---|
| `tests/generator.test.ts` | Hode og struktur; at generert kode gir **samme element som forhåndsvisningen**; listesider; EM-varianten; escaping; oppryddingskjeder og parenteser; dobbelt mappede felt; filnavn. |
| `tests/importer.test.ts` | Rundtur med innbakte innstillinger; `*/` i verdier; oppdagelse av håndredigering; at **generer → importer → generer gir byte-identisk kode** (med og uten EM); håndskrevne mønstre og advarsler; «behold koden»; `indexOf`-betingelser; syntaksfeil. |
| `tests/selector.test.ts` | Filtrering av klasser; entydige og generaliserte selektorer; kandidater; metatagger. |
| `tests/harness.ts` | Et minimalt Zotero-sandkassemiljø: `Zotero.Item`, `text`, `attr`, `ZU` (fra `zu.ts`), `Zotero.selectItems`, `requestDocument` (fra fixturer) og en etterligning av Embedded Metadata. Kjører generert kode med `new Function` og samler lagrede elementer. |
| `tests/specs.ts` | Et felles eksempeloppsett for en rapportside. |
| `tests/fixtures/` | `report.html` (enkeltside) og `list.html` (listeside). |

**Kontroller utover enhetstestene.** Før større endringer i generatoren er det nyttig å:

- kjøre ESLint-oppsettet i en klone av [zotero/translators](https://github.com/zotero/translators) på en generert fil (`npm install`, deretter `npx eslint "Fil.js"`; linteren trenger minst to commits i historikken, så bruk ikke en klone med `--depth 1`);
- kjøre importøren mot alle filene i en klone av zotero/translators og kontrollere at ingen gir unntak;
- teste utvidelsen i en ekte nettleser, f.eks. med Playwright og `--load-extension` i Edge (`channel: 'msedge'`). Panelet kan åpnes som vanlig side (`chrome-extension://<id>/sidepanel.html`) i et eget vindu; se `activeTab()` i [kapittel 6](#6-meldinger-mellom-panel-og-side).

## 10. Skript

| Kommando | Beskrivelse |
|---|---|
| `npm run update-schema` | Henter `schema.json` fra [zotero/zotero-schema](https://github.com/zotero/zotero-schema) og skriver et nedkortet utdrag til `src/assets/schema.json`. Tar valgfritt en lokal fil: `node scripts/update-schema.mjs sti/til/schema.json`. Språkene som tas med, står i `LOCALES` i skriptet. |
| `node scripts/make-icons.mjs` | Tegner ikonene (16, 32, 48, 96 og 128 px) til `public/icon/`, uten avhengigheter. |

## 11. Bygge og publisere

```bash
npm run build          # .output/chrome-mv3
npm run build:edge     # .output/edge-mv3
npm run build:firefox  # .output/firefox-mv3
npm run zip            # .output/*-chrome.zip, for Chrome Web Store / Edge Add-ons
npm run zip:firefox    # .output/*-firefox.zip og kildekodearkiv, for addons.mozilla.org
```

- **Versjonsnummer** hentes fra `version` i `package.json`.
- **Firefox:** utvidelses-ID-en er `zotero-translator-generator@sstraume97.github.io` (`browser_specific_settings.gecko.id` i `wxt.config.ts`). Laveste versjon er 128. `data_collection_permissions` er satt til `none`, som addons.mozilla.org krever for nye utvidelser.
- **Manifestets beskrivelse** er lokalisert i `public/_locales/{en,nb}/messages.json`.
- **CI:** `.github/workflows/ci.yml` kjører typesjekk, tester og bygg for Chrome og Firefox ved push til `main` og i pull requests.

## 12. Versjoner og utgivelser

### Versjonsnummer

Utvidelsen følger [semantisk versjonering](https://semver.org/lang/no/) på formen `MAJOR.MINOR.PATCH`:

| Del | Økes når | Eksempel |
|---|---|---|
| `PATCH` | Feilrettinger uten ny funksjonalitet | 0.2.0 → 0.2.1 |
| `MINOR` | Ny funksjonalitet, eller (før 1.0) endringer som ikke er bakoverkompatible | 0.2.1 → 0.3.0 |
| `MAJOR` | Endringer som ikke er bakoverkompatible, etter 1.0 | 1.4.2 → 2.0.0 |

Som «ikke bakoverkompatibel» regnes særlig endringer som gjør at lagrede prosjekter eller filer med innbakte innstillinger ikke kan åpnes som før. Slike endringer krever også at `version` i `TranslatorSpec` økes (se [kapittel 5](#5-datamodellen)).

Versjonsnummeret har én kilde: `version` i `package.json`. WXT skriver det inn i `manifest.json`, og panelet viser det i bunnlinjen (`browser.runtime.getManifest().version`). Nettleserbutikkene krever at versjonen er høyere for hver opplasting, og Chromium godtar bare opptil fire tall skilt med punktum. Bruk derfor ikke forhåndsversjonssuffiks som `-beta.1`.

### Endringslogg

Alle vesentlige endringer føres i [CHANGELOG.md](../CHANGELOG.md) etter [Keep a Changelog](https://keepachangelog.com/no/1.1.0/). Endringer føres under *Ikke utgitt* etter hvert som de gjøres, gruppert som *Lagt til*, *Endret*, *Rettet*, *Fjernet* og *Sikkerhet*.

### Slik lages en ny versjon

1. Flytt punktene under *Ikke utgitt* i `CHANGELOG.md` til en ny overskrift med versjonsnummer og dato, oppdater sammenligningslenkene nederst i filen, og commit.
2. Øk versjonen. Kommandoen oppdaterer `package.json` og `package-lock.json`, committer og lager taggen `vX.Y.Z`:

   ```bash
   npm version patch    # eller minor / major
   ```

3. Send commit og tagg til GitHub:

   ```bash
   git push --follow-tags
   ```

4. Bygg pakkene som skal distribueres:

   ```bash
   npm run zip
   npm run zip:firefox
   ```

Kontroller til slutt at versjonsnummeret i bunnlinjen i panelet og på utvidelsessiden i nettleseren stemmer med den nye versjonen.

### Utviklingsbygg

Mellom versjoner beholder utviklingsbygg samme versjonsnummer. Når du laster et nytt bygg inn i nettleseren, må utvidelsen lastes inn på nytt på utvidelsessiden (↻), og åpne faner må lastes på nytt. Se [Feilsøking](feilsoking.md#utvidelsen-virker-ikke-etter-en-oppdatering).

## 13. Oppskrifter for vanlige endringer

### Ny opprydding (transform)

1. `model.ts`: legg til varianten i `Transform`.
2. `generator.ts`: legg til kode i `transformExpr`. Bruk `paren()` rundt innkommende uttrykk når det får en metode eller en operator.
3. `evaluate.ts`: legg til samme virkning i `applyTransform` (og i `zu.ts` hvis det trengs en hjelpefunksjon).
4. `importer.ts`: gjenkjenn koden i `parseValue`, slik at rundturen fortsatt er fullstendig.
5. `mapping.tsx`: legg til i `TRANSFORMS` (og i UI-et for eventuelle innstillinger).
6. `i18n.ts`: tekster på begge språk.
7. Tester: legg transformen inn i en generator-test som kjører koden, og i rundturtesten.
8. Dokumentasjon: `brukerveiledning.md` (5.3), `generert-kode.md` (5) og eventuelt `redigere-eksisterende.md` (6).

### Ny kildetype eller nytt attributt

Samme mønster som over: `ValueSource` → `sourceExpr` → `readSource` → `parseValue` → `mapping.tsx`.

### Nytt språk i grensesnittet

1. Legg til et nytt objekt av typen `Strings` i `i18n.ts`, og utvid `setLanguage`.
2. Legg språkkoden til `LOCALES` i `scripts/update-schema.mjs`, kjør `npm run update-schema`, og utvid `setSchemaLocale`.
3. Legg til `public/_locales/<kode>/messages.json`.

### Oppdatere Zotero-skjemaet

`npm run update-schema`, kjør testene og commit `src/assets/schema.json`.

## 14. Konvensjoner

- **Kode og kommentarer** skrives på engelsk; brukerrettet tekst går gjennom `i18n.ts`.
- **Generert kode** skal følge zotero/translators: tabulatorinnrykk, enkle anførselstegn, strukturen i `.bin/templates/web.js`, ingen utdaterte funksjoner (`ZU.doGet`, `ZU.processDocuments`).
- **Generator og forhåndsvisning** skal gi samme resultat; testen «produces code that yields the same item as the live preview» skal alltid passere.
- **Importøren** skal kunne lese alt generatoren lager, uten advarsler.
- **Linjeskift** er LF i repoet (`.gitattributes`).

## 15. Lisens og tredjepartsinnhold

Utvidelsen er lisensiert under GNU Affero General Public License, versjon 3 eller senere (AGPL-3.0-or-later), samme lisens som Zotero. Den fullstendige lisensteksten står i [LICENSE](../LICENSE).

**Lisensmerknader.** Følgende er på plass, og skal holdes ved like:

- Hver kildefil (`src/`, `scripts/`, `tests/`, `wxt.config.ts`) starter med en merknad på denne formen, som FSF anbefaler:

  ```ts
  // SPDX-License-Identifier: AGPL-3.0-or-later
  // Copyright (C) 2026 Sondre Bogen-Straume
  ```

  Nye filer skal få samme merknad. Bidragsytere kan legge til egen copyright-linje.
- Sidepanelet viser nederst en merknad med opphavsrett, at programmet gis uten garanti, lisensen og lenke til kildekode og lisens («Appropriate Legal Notices», AGPL § 0 og § 5 d).
- `package.json` har `"license": "AGPL-3.0-or-later"`.

**Distribusjon.** AGPL krever at mottakere av programmet kan få tilgang til den tilsvarende kildekoden (§ 6). Publiseres utvidelsen (f.eks. i en nettleserbutikk), må kildekoden være tilgjengelig for mottakerne, f.eks. ved at GitHub-repoet er offentlig eller ved at kildekodearkivet (`npm run zip:firefox` lager et) gjøres tilgjengelig. Lenken i panelet peker på GitHub-repoet.

**Tredjepartsinnhold:**

- `src/assets/schema.json` er et utdrag av [zotero/zotero-schema](https://github.com/zotero/zotero-schema), som Zotero publiserer for bruk i tredjepartsapplikasjoner.
- Translatorene utvidelsen lager, får Zoteros AGPL-lisensblokk (se [Referanse for generert kode](generert-kode.md#3-lisensblokken)).
- Avhengigheter: Preact, acorn og acorn-walk (alle MIT, forenlig med AGPL).
