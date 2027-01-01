# Utviklerveiledning

[English](../development.md) · **Norsk**

Dette dokumentet beskriver hvordan utvidelsen er bygd opp, og hvordan den videreutvikles og testes. Hvordan du sender inn endringer, står i [Bidra](CONTRIBUTING.md).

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
| Kodeeditor | [CodeMirror](https://codemirror.net) 6 | Editoren og sammenligningen av forslag (`@codemirror/merge`). |
| Tester | [Vitest](https://vitest.dev) 5 og [happy-dom](https://github.com/capricorn86/happy-dom) | happy-dom gir DOM i Node. |

## 2. Kom i gang

Krever [Node.js](https://nodejs.org/) 22.12 eller nyere.

```bash
npm install          # kjører også «wxt prepare», som genererer .wxt/ med typer
npm run dev          # Chrome med automatisk omlasting
npm run dev:firefox  # Firefox med automatisk omlasting
npm test             # enhetstester
npm run compile      # typesjekk (tsc --noEmit)
```

`npm run dev` starter en egen nettleserprofil med utvidelsen lastet inn. Endringer i panelet lastes automatisk; endringer i innholdsskriptet krever at siden lastes på nytt.

## 3. Arkitektur

```mermaid
flowchart TD
  accTitle: Delene av utvidelsen
  accDescr: Nettleserfanen og sidepanelet sender meldinger til hverandre. Sidepanelet lagrer prosjekter i storage.local og henter fra Zotero og GitHub.
  tab["`**Nettleserfane**
  content.ts
  Picker: elementvelger
  Highlighter: markering av treff
  evaluate(): kjører spec
  metaTags(): metatagger`"]
  panel["`**Sidepanel**
  sidepanel/App.tsx
  Innstillinger (TranslatorSpec)
  Forhåndsvisning, tester, kode
  OpenDialog: åpne filer
  store.ts: prosjekter`"]
  storage["`**storage.local**
  Lagrede prosjekter`"]
  sources["`**Zotero og GitHub**
  Zotero: 127.0.0.1:23119`"]
  tab <-->|meldinger| panel
  panel --> storage
  panel -->|"fetch()"| sources
```

`background.ts` åpner panelet når ikonet klikkes.

Delt logikk ligger i `src/lib/` og er uavhengig av nettleser-API-ene, slik at den kan testes i Node:

```mermaid
flowchart TD
  accTitle: Fra fil til innstillinger og tilbake
  accDescr: En eksisterende .js-fil leses av translatorFile.ts og importer.ts til TranslatorSpec. Derfra skriver generator.ts og translatorFile.ts en ny .js-fil, og evaluate.ts lager forhåndsvisningen og kjører testcasene.
  old["`**Eksisterende .js-fil**`"] --> read["translatorFile.ts"]
  read --> importer["importer.ts"]
  importer --> spec["`**TranslatorSpec**
  model.ts`"]
  spec --> generator["generator.ts"]
  generator --> write["translatorFile.ts"]
  write --> new["`**Ny .js-fil**`"]
  spec --> evaluate["evaluate.ts"]
  evaluate --> preview["`**Forhåndsvisning**
  og testcaser`"]
```

Et sentralt prinsipp er at **`generator.ts` og `evaluate.ts` har samme semantikk**: koden som genereres, skal gi samme element som evalueringen. Testene kontrollerer dette ved å kjøre den genererte koden og sammenligne. Endres det ene, må det andre endres tilsvarende. `evaluate.ts` brukes til treff, markering og verdier per felt mens brukeren arbeider, og som forhåndsvisning i Firefox; i Edge og Chrome kommer selve forhåndsvisningen fra Zoteros motor.

### Zoteros motor

Forhåndsvisningen og testkjøringen i Edge og Chrome bruker Zoteros egen oversettelsesarkitektur, [zotero/translate](https://github.com/zotero/translate), med [zotero/utilities](https://github.com/zotero/utilities) og Zoteros skjema. Den kjører den ferdige translatorfilen, ikke innstillingene.

```mermaid
flowchart TD
  accTitle: Zoteros motor i sandkassen
  accDescr: Nettleserfanen gir sidepanelet sidens HTML slik den er nå. Sidepanelet sender koden, adressen og HTML-en til sandkassen med postMessage, og sandkassen ber panelet om nettforespørsler (http) og andre translatorer (getTranslator).
  tab["`**Nettleserfane**
  content.ts`"]
  panel["`**Sidepanel**
  lib/engine.ts
  run() med code, url og html
  fetch() for motoren
  Translatorer ved behov`"]
  engine["`**engine.html (sandkasse)**
  engine-main.ts
  Zoteros skript
  Translatorer: EM og RDF
  ItemSaver samler elementene
  Test og diff fra Zotero`"]
  tab -->|pageHtml| panel
  panel -->|postMessage| engine
  engine -->|"http, getTranslator"| panel
```

- **Sandkasseside.** Zotero kjører translatorkode med `eval`. I MV3 er det bare tillatt i sider som er oppført under `sandbox.pages` i manifestet (`wxt.config.ts`). En sandkasseside har et ugjennomsiktig opphav (`null`): den har ingen utvidelses-API-er, kan ikke gjøre forespørsler til andre nettsteder og kan ikke laste ES-moduler fra utvidelsen. Derfor er `public/engine.html` statisk HTML med vanlige skript i samme rekkefølge som `example/index.html` i zotero/translate, og `engine-main.ts` bygges som et vanlig skript (`defineUnlistedScript`). Skjemaet, datoformatene og de medfølgende translatorene ligger i `public/engine/zotero/data.js`, fordi siden ikke kan hente filer med `fetch()`.
- **Siden.** Panelet ber innholdsskriptet om sidens HTML (`pageHtml`, uten utvidelsens overlegg) og sender den til motoren, som leser den med `DOMParser`, legger til `<base>` for relative lenker og gir dokumentet `location` med en `Proxy`, slik `Zotero.HTTP.wrapDocument` gjør.
- **Det en bruker av zotero/translate må levere** (se README-en der): `Zotero.HTTP.request` sender forespørselen til panelet (`http`), som gjør den med `fetch()` og nettleserens informasjonskapsler; `processDocuments` og `wrapDocument` bygger på den. Oppslag av translatorer (`setTranslatorProvider`) gir Embedded Metadata og RDF fra `data.js`, og spør ellers panelet (`getTranslator`), som prøver Zotero på maskinen og deretter `www.zotero.org/repo/code/<id>`. `ItemSaver.saveItems` returnerer kopier av elementene.
- **Kjøring.** Som `HTTPWebTranslationEnvironment` i Zoteros testkjører: `setTranslator`, `getTranslators(false, true)` (kjører `detectWeb`), deretter `translate()`. `selectItems` velger ingenting i forhåndsvisningen (treffene vises) og de tre første i tester. Kjøringene går én om gangen, med tidsgrense.
- **Sammenligning.** `Test`, `sanitizeItem`, `deepEqual` og `diff` er Zoteros egne (`testTranslators/test.mjs` og `diff.mjs`, kopiert til `src/vendor/zotero/`). `compare()` i `engine-main.ts` følger `TranslatorTester#_translateWeb` og `#runTest`.
- **Firefox** har ikke `sandbox.pages`, og MV3 tillater ikke `eval` i andre utvidelsessider. Motoren er utelatt fra Firefox-bygget (`build:publicAssets`-kroken og `exclude` i `engine-main.ts`), og `Engine.ready` svarer straks `available: false`. Panelet bruker da `evaluate()`.

## 4. Moduler

### `src/lib/model.ts`

Datamodellen (se [kapittel 5](#5-datamodellen)) og små hjelpefunksjoner.

| Eksport | Beskrivelse |
|---|---|
| `TranslatorSpec` og deltyper | Alle innstillinger. |
| `EM_TRANSLATOR_ID` | ID-en til Embedded Metadata. |
| `FILE_KINDS` | MIME-type, standardtittel og filendelse per vedleggstype. |
| `DEFAULT_VARIANT` | Nøkkelen `default` for standardtypen. |
| `newSpec(pageUrl?, creator?)` | Nytt, tomt oppsett. Navn fra domenet, target fra `targetFromUrl`, ny UUID. |
| `newFileAttachment(delvis?)` | Ny vedleggsrad med standardverdier. |
| `migrateSpec(spec)` | Gjør et oppsett i et hvilket som helst eldre format om til gjeldende format. Idempotent. Brukes ved lasting av prosjekter og ved import av innbakte innstillinger. |
| `variantKeys(rules)` | Lesbare, unike nøkler for reglene i generert kode (`nou`, `rundskriv`, `avgjorelse`). |
| `targetFromUrl(url)` | `^https?://(www\.)?domene/`, med port hvis adressen har en. |
| `labelFromUrl(url)` | Domenet uten `www.`. |
| `escapeRegex(s)` | Escaper regex-metategn (ikke `/`). |
| `uid()`, `uuid()` | Kort rad-ID / UUID v4. |

### `src/lib/generator.ts`

Lager kildekoden.

| Eksport | Beskrivelse |
|---|---|
| `generateTranslator(spec, { tests?, now? })` | Hele filen uten innstillingsblokk. |
| `variantsOf(spec)`, `appliesTo(rules, variant)` | Variantene (én per typeregel, pluss standardtypen) og om en innstilling gjelder en variant. Brukes også av `evaluate.ts` og panelet. |
| `fieldLines(mapping, guard)` | Kodelinjene for ett felt (med reservekilder og oppryddinger). `guard = true` gir `if (x) item.f = x;` (EM-modus). |
| `creatorLines`, `tagLines`, `fileLines` | Løkkene for én personrad, emneordene og én vedleggsrad. |
| `sourceExpr(source)` | Uttrykket for en kilde. |
| `LABEL_HELPER`, `TEXT_WITHOUT_HELPER`, `usesLabelSource`, `usesTextWithout` | Hjelpefunksjonene `getValueByLabel` og `getTextWithout`, og om de trengs. |
| `invalidPatterns(spec)` | Alle regex-mønstre som ikke kan tolkes. |
| `isValidRegex`, `isAtomic(expr)` | Hjelpere for mønstre og parenteser. |
| `header(spec, lastUpdated)` | Hodeobjektet. |
| `testCasesBlock(tests)`, `normalizeTestItem(item)` | Testblokken med feltrekkefølge som i zotero/translators. |
| `formatZoteroDate(date?)` | `ÅÅÅÅ-MM-DD TT:MM:SS` i UTC. |
| `fileName(spec)` | Filnavn med ulovlige tegn erstattet. |
| `q(s)`, `re(pattern, flags?)` | Streng- og regex-literaler med escaping. Et ugyldig mønster blir `new RegExp('…')`, slik at generering aldri kaster unntak. |

Innenfor `scrape` bygges koden av en intern `Body`, som pakker linjer inn i `if (variant …)`-blokker og slår sammen påfølgende linjer med samme betingelse. For hvert felt slås feltnavnet opp per variant med `resolveField`; varianter med samme navn deler en blokk, og den første mappingen av et felt per variant vinner.

### `src/lib/translatorFile.ts`

Lesing og skriving av hele filer.

| Eksport | Beskrivelse |
|---|---|
| `parseTranslatorFile(raw)` | Deler en fil i `header`, `code`, `testCases` og `embedded` (innstillingsblokken, fjernet fra `code`). Hodet finnes med samme regex som zotero/translators' verktøy. |
| `buildGeneratedFile(spec, { embedSpec, ...GenerateOptions })` | Generert fil, eventuelt med innstillingsblokk og kontrollsum. |
| `buildPreservedFile(original, spec, tests, now?)` | Modusen *Rediger koden*: nytt hode og nye tester rundt koden. |
| `codeWasEdited(parsed)` | Sammenligner kontrollsummen i blokken med koden. |
| `codeBody(code)`, `hash(s)` | Koden etter lisensblokken, normalisert; FNV-1a. |

### `src/lib/importer.ts`

| Eksport | Beskrivelse |
|---|---|
| `importTranslator(raw, { fromCode? })` | Returnerer `{ spec, parsed, origin, warnings, complete, code }`. `code` forteller hvor hver innstilling står i koden (se `codeLinks.ts`). Med `fromCode` ses det bort fra innbakte innstillinger. `origin` er `'embedded'` eller `'parsed'`; `complete` er sann når ingenting gikk tapt. Innbakte innstillinger migreres med `migrateSpec`. |
| `parseValue(node, vars)` | Gjenkjenner et verdiuttrykk (AST-node) som kilde, reservekilder og oppryddinger. |

Analysen går slik:

1. Funksjoner på toppnivå samles. `var ITEM_TYPES = {…}` sammen med `getVariant` gir typeregler (`analyzeVariants`); annen toppnivåkode gir advarsel.
2. `detectWeb`, `getSearchResults` og (uten typeregler) elementtypen analyseres.
3. I hver øvrige funksjon samles lokale variabler og navnet på elementet i `itemDone`-håndterere. Deretter gjenkjennes tilordninger og `push`-kall med forfedrene (`acorn-walk.ancestor`), slik at omsluttende løkker og `if (variant …)`-blokker kan leses.
4. Variabler slås opp **leksikalsk** (`scopeVars`): deklarasjoner og `x = f(x)`-kjeder i de omsluttende blokkene fram til setningen som bruker dem. Det er nødvendig fordi generert kode gjenbruker navn som `fileURL`, `date` og `title` i flere blokker.

Advarsler har formen `nøkkel` eller `nøkkel:detalj` og oversettes i `i18n.ts` (`describeWarnings`). Hele listen over mønstre står i [Redigere eksisterende translatorer](redigere-eksisterende.md#6-hva-som-gjenkjennes-i-håndskrevet-kode).

### `src/lib/codeLinks.ts`, `src/lib/codeProject.ts` og `src/lib/xpath.ts`

Delvis redigering av kode som ikke er laget av generatoren.

| Eksport | Beskrivelse |
|---|---|
| `CodeInfo` | `links`: hvilket område i koden hver innstilling står i. `blocks`: egendefinert kode. `types`: elementtypene koden kan velge. `locked`: innstillinger panelet ikke kan endre. `insert`: hvor nye setninger kan settes inn. |
| `applySpecToCode(code, info, prev, next)` | Skriver forskjellen mellom to innstillinger inn i koden. Bare koblede områder skrives om. Endringer som ikke er trygge, avvises med en grunn (`Refusal`), og resultatet må kunne tolkes som JavaScript. |
| `openCode`, `readCode`, `codeFromSettings`, `changeSettings` | Overgangene for `CodeState`: åpne en fil, lese endret kode, begynne på generert kode, og endre fra panelet. |
| `xpathToSelector(xpath)` | CSS-selektoren som treffer nøyaktig de samme elementene, eller `null`. |

Regelen er at panelet heller skal si nei enn å gjette. Et mønster importøren kjenner igjen, må kunne skrives tilbake uten at noe annet endres; `tests/corpus.test.ts` kontrollerer det på hele zotero/translators.

### `src/lib/claude.ts` og `public/claude-bridge.mjs`

`claude.ts` bygger spørsmålet (`buildPrompt`), leser svaret (`parseAnswer`: tekst og SEARCH/REPLACE-blokker) og setter blokkene inn (`applyEdits`: hver blokk må passe nøyaktig ett sted). `askClaude` og `bridgeStatus` snakker med broen.

Broen er én fil uten avhengigheter. Den ligger i `public/`, så den følger med utvidelsen og kan lastes ned fra panelet. Under utvikling: `npm run claude-bridge`.

| Kall | Svar |
|---|---|
| `GET /status` | `{ name, protocol, claude }`; `claude` er versjonen, eller `null` når Claude Code ikke finnes |
| `POST /ask` med `{ prompt, model }` | NDJSON: `{ type: 'text', text }` …, og til slutt `{ type: 'done' }` eller `{ type: 'error', code, message }` |

Sikkerheten bygger på disse reglene, som er dekket av `tests/claude.test.ts`:

- Broen lytter bare på `127.0.0.1` og krever tilkoblingskoden (`Authorization: Bearer`). `Origin` fra nettsider og ukjente `Host` avvises.
- Claude Code kjøres med `--tools ""`, `--strict-mcp-config` og `--safe-mode` i en tom, midlertidig mappe. Spørsmålet sendes på stdin, aldri som argument.
- Innhold fra siden og filen er data: Det står i egne tagger, og avsluttende tagger i innholdet uskadeliggjøres. Et svar endrer ingenting før brukeren godtar det.

Økes `PROTOCOL` i den ene filen, må den også økes i den andre.

### `src/lib/evaluate.ts`

| Eksport | Beskrivelse |
|---|---|
| `evaluate(spec, doc, url)` | Returnerer `Evaluation`: `detected`, `variant` (navnet på regelen som traff, `''` for standardtypen, `null` uten regler), `item` (i testcaseformat), resultat per felt (`value`, `matches`, `inactive`, `error`), treff per personrad, antall emneord, vedlegg per vedleggsrad (`fileMatches`) og treffliste. |
| `pageVariant(spec, doc, url)`, `conditionMatches` | Hvilken variant siden tilhører. |
| `readSource`, `valueByLabel`, `applyTransform`, `evaluateField`, `findFiles`, `searchResults`, `countMatches` | Delene av evalueringen. |

Kjøres i innholdsskriptet, altså i sidens DOM. Ugyldige selektorer gir ingen treff, og ugyldige regex-mønstre i gjenkjenning, typeregler, adressefiltre eller *Del på* behandles som ikke oppfylt eller ikke satt. En ugyldig regex i en opprydding gir en feilmelding i feltets resultat (`error`), som panelet viser i rødt. Ingen av delene kaster unntak ut av `evaluate`.

### `src/lib/zu.ts`

Forenklede utgaver av `trimInternal`, `cleanAuthor`, `strToISO`, `cleanDOI`, `cleanISBN`, `cleanISSN`, `capitalizeTitle` og `htmlSpecialChars` for `evaluate.ts`. De er skrevet fra bunnen av. `strToISO` forstår norske og engelske månedsnavn. Zoteros egne utgaver brukes av motoren.

### `src/lib/engine.ts` og `src/lib/engineProtocol.ts`

| Eksport | Beskrivelse |
|---|---|
| `engine()` | Motoren for panelet (én per panel). `ready` gir `{ available, error, versions }`. |
| `Engine#run({ code, url, html, expected? })` | Kjører translatorfilen på siden og gir `EngineResult`: `targetMatches`, `detected`, `items` (renset som testcaser), `selectItems`, `error`, `log` og, med `expected`, `test` (`status`, `reason`, `diff`, `updated`). Tidsgrense 60 s. |
| `fetchPage(url)` | Henter en testside som statisk HTML, med tegnsett fra overskrift eller `<meta charset>`. |

Meldingene er beskrevet i `engineProtocol.ts`; se [Zoteros motor](#zoteros-motor).

### `src/lib/robustness.ts`

| Eksport | Beskrivelse |
|---|---|
| `selectorUses(spec)` | Alle selektorer i oppsettet: typeregler, gjenkjenning, treff-lenker, felt med reservekilder, personer, emneord og vedlegg, med «Gjelder for». |
| `pageReport(spec, uses, doc, url)` | Regelen siden treffer, og antall treff per selektor (`undefined` når den ikke gjelder for typen, `null` for ugyldig selektor). |
| `countMatches`, `parsePage` | Delene av sjekken. |

### `src/lib/selector.ts`

| Eksport | Beskrivelse |
|---|---|
| `candidates(el)` | Entydig og generalisert selektor med antall treff. |
| `uniqueSelector(el)` | Går oppover fra elementet til selektoren er entydig; legger til `:nth-of-type` bare ved behov; forkorter til slutt (`simplify`). |
| `similarSelector(el)` | Elementets egen beskrivelse, avgrenset av nærmeste forelder med stabilt kjennetegn (inntil seks nivåer opp). |
| `describe(el)` | Selektorfragment for ett element: stabil `id` → stabile attributter → inntil to stabile klasser → tagg. |
| `isStableClass(c)`, `isStableId(id)` | Filtrene for presentasjonsklasser og genererte navn. |
| `metaTags(doc)`, `looksLikeEMSource(tags)` | Metatagger på siden; om de ligner kilder Embedded Metadata forstår. |
| `jsonLdPaths(doc)` | Stiene i sidens JSON-LD med en eksempelverdi, etter de samme reglene som `getJSONLD` (forslagene i kilden *JSON-LD*). |

### `src/lib/schema.ts` og `src/assets/schema.json`

Et nedkortet utdrag av Zoteros skjema (elementtyper, felt, basisfelt, roller, samt navn på norsk og engelsk).

| Eksport | Beskrivelse |
|---|---|
| `itemTypes()` | Elementtyper sortert etter navn i valgt språk. |
| `fieldsFor(type)`, `creatorTypesFor(type)` | Felt og roller for en type, i Zoteros rekkefølge. |
| `resolveField(type, field)` | Oversetter mellom basisfelt og typespesifikke felt (`publisher` ↔ `institution`); `null` når typen ikke har feltet. |
| `fieldLabel`, `itemTypeLabel`, `creatorTypeLabel`, `setSchemaLocale` | Navn i valgt språk. |

### `src/lib/sources.ts`

Klienten for Zotero og GitHub, se [kapittel 8](#8-zotero-og-github).

### `src/lib/i18n.ts`

Alle tekster i grensesnittet, på engelsk (`en`) og norsk bokmål (`nb`). `nb` er typet mot `en`, så TypeScript avviser manglende nøkler. `t` er en proxy som slår opp i valgt språk. `resolveLanguage(valg, nettleserspråk)` gir språket, og `applyLanguage` i `sidepanel/language.ts` setter det for panelet og skjemaet, ved start og når brukeren velger et annet.

### `src/lib/messages.ts`

Typer for meldingene mellom panel og innholdsskript.

### `src/entrypoints/`

| Fil | Beskrivelse |
|---|---|
| `background.ts` | Chromium: `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`. Firefox: `sidebarAction.toggle()` ved klikk på ikonet. |
| `content.ts` | Innholdsskriptet. Registreres for `<all_urls>`, og injiseres i tillegg ved behov med `scripting.executeScript`. En global markør hindrer dobbel initialisering. Overlegget ligger i en shadow root (`#ztg-overlay-host`), slik at sidens CSS ikke påvirker det. |
| `engine-main.ts` | Motoren, lastet av `public/engine.html` (se [Zoteros motor](#zoteros-motor)). Ikke med i Firefox-bygget. |
| `sidepanel/App.tsx` | Hovedkomponenten: tilstand, fanesporing, evaluering, kjøring i motoren (500 ms etter siste endring), elementvelger og seksjonene Translator, Gjenkjenning og Kode, samt bunnlinjen med lisensmerknad. |
| `sidepanel/testing.tsx` | Seksjonene Forhåndsvisning og Testcaser: resultat fra motoren (eller `evaluate()` i Firefox), *Kjør alle tester*, diff, *Bruk det nye resultatet* og selektortabellen. |
| `sidepanel/rules.tsx` | Elementtype og typeregler (`ItemTypeControls`). |
| `sidepanel/mapping.tsx` | Seksjonene Felt og Personer, kildeeditoren (`SourceEditor`, brukt også av typeregler, betingelser, reservekilder og maldeler), malredigering (`TemplateEditor`), kilde med reservekilder og oppryddinger (`ChainEditor`), oppryddinger (`Transforms`, med tabeller og datoformat), «Hentes fra» (`ListFromSelect`), «Gjelder for» (`RulesChips`) og standardvalg for oppryddinger og attributter. |
| `sidepanel/files.tsx` | Seksjonene Emneord, Notater og Vedlegg. |
| `sidepanel/CodeEditor.tsx` | Kodeeditoren og sammenligningen av et forslag. |
| `sidepanel/custom.tsx` | Koblingen mellom innstillinger og kode: `CodeContext`, linjehenvisninger og listene over egendefinert kode. |
| `sidepanel/ClaudeSection.tsx`, `sidepanel/Markdown.tsx` | Seksjonen Claude Code. Svar vises som elementer, aldri som HTML. |
| `sidepanel/OpenDialog.tsx` | Dialogen *Åpne…*. |
| `sidepanel/components.tsx` | `Section`, `Field`, `Count`, `SelectorInput`, `Alternatives`. |
| `sidepanel/tab.ts` | Kommunikasjon med fanen: `activeTab`, `ensureContent`, `pick`, `evaluateSpec`, `pageInfo`, `pageHtml`, `highlight`, og `loadInTab` for tester med *Vent på skript*. |
| `sidepanel/store.ts` | Prosjektlagring, med migrering ved lasting, og innstillingene for panelet. |
| `sidepanel/language.ts` | Setter språket i panelet. |
| `sidepanel/style.css` | Stiler med lyst og mørkt tema (`prefers-color-scheme`). |

## 5. Datamodellen

```ts
interface TranslatorSpec {
  version: 3;
  meta: { translatorID; label; creator; target; priority };
  itemType: string;                       // typen, eller standardtypen med regler
  typeRules: TypeRule[];                  // tom = én type
  ruleFallback: 'default' | 'none';
  useEM: boolean;
  detection: { urlPattern: string; selector: string };
  fields: FieldMapping[];
  creators: CreatorMapping[];
  tags: TagConfig;
  notes: NoteMapping[];
  attachments: { snapshot: boolean; files: FileAttachment[] };
  multiple: { enabled: boolean; rowSelector: string };
  testUrls: string[];
}

interface TypeRule { id; name; itemType; condition: RuleCondition }
type RuleCondition =
  | { kind: 'url'; pattern: string }
  | { kind: 'exists'; selector: string }
  | { kind: 'value'; source: ValueSource; pattern: string };   // regex med flagget i

// En kilde med reservekilder og oppryddinger: felt, notater og deler av en mal
interface ValueChain { source: ValueSource; fallbacks: ValueSource[]; transforms: Transform[] }
interface FieldMapping extends ValueChain { id; field; rules: string[]; condition?: FieldCondition }
interface FieldCondition { source: ValueSource; pattern: string; negate: boolean }  // regex med flagget i
interface NoteMapping extends ValueChain { id; title: string; rules: string[] }
interface TemplatePart extends ValueChain { name: string }    // name er et JavaScript-navn

type ValueSource =
  | { kind: 'selector'; selector: string; attribute: string; all?: boolean; join?: string; exclude?: string }
  | { kind: 'label'; label: string }
  | { kind: 'constant'; value: string }
  | { kind: 'url' }
  | { kind: 'template'; template: string; parts: TemplatePart[] }
  | { kind: 'jsonld'; path: string };

type Transform =
  | { kind: 'regex'; pattern } | { kind: 'replace'; pattern; replacement }
  | { kind: 'date' } | { kind: 'doi' } | { kind: 'isbn' } | { kind: 'issn' }
  | { kind: 'titleCase' } | { kind: 'prefix'; value } | { kind: 'suffix'; value }
  | { kind: 'map'; name: string; entries: [string, string][]; unmatched: 'keep' | 'empty' }
  | { kind: 'formatDate'; locale: 'nb' | 'en' };

// Personer og emneord: fra alle elementer som passer, eller fra én verdi
interface CreatorMapping {
  id; creatorType; from: 'elements' | 'value';
  selector; attribute;          // from = 'elements'
  value: ValueSource;           // from = 'value'
  split; transforms: Transform[];                // oppryddinger av hvert navn
  nameFormat: 'firstLast' | 'lastFirst' | 'single'; rules: string[];
}
interface TagConfig { from; selector; attribute; value: ValueSource; split; transforms: Transform[] }

interface FileAttachment {
  id; selector; attribute; all: boolean; urlFilter: string;
  kind: 'pdf' | 'word' | 'excel' | 'powerpoint' | 'epub' | 'html' | 'other' | 'link';
  titleFrom: 'text' | 'fixed'; title: string; rules: string[];
}
```

- `rules` inneholder regel-ID-er, og `default` for standardtypen. Tom liste betyr alle typer.
- Kilden *Metatagg* i grensesnittet er ingen egen type, men en `selector`-kilde med selektor som begynner på `meta[` og attributtet `content`.
- **Versjon 1** (0.1–0.2) hadde `tagSelector` og `attachments.pdfSelector` og manglet `typeRules`, `fallbacks`, `rules` og `attribute`. `migrateSpec` fyller inn standardverdier og gjør `pdfSelector` om til en vedleggsrad.
- **Versjon 2** (0.3–0.4) manglet `from`, `value` og `transforms` på personer og emneord, `condition` på felt og `notes`. `migrateSpec` fyller inn `from: 'elements'`, tomme oppryddinger og en tom notatliste.
- Navnet på en tabell (`map.name`) er det brukeren skrev. `resolveTables()` lager det endelige navnet i koden (`tableName()`, pluss `_2` osv. ved kollisjon) på en kopi av innstillingene; importøren leser navnet fra koden.
- Kilder som ikke leser noe ennå (tom selektor, etikett, sti eller mal), gir `''` i koden. Et felt der ingen kilde leser noe, utelates (`effectiveChain()`), både i koden og i `evaluate()`.

Endres modellen på en måte som ikke er bakoverkompatibel, må `version` økes, `migrateSpec` utvides, og importøren må kunne lese den gamle formen.

## 6. Meldinger mellom panel og side

Panelet sender meldinger til innholdsskriptet med `tabs.sendMessage` (`PanelToContent`):

| Melding | Svar | Formål |
|---|---|---|
| `{ type: 'ping' }` | `'pong'` | Om innholdsskriptet kjører. |
| `{ type: 'pageInfo' }` | `PageInfo` | Adresse, tittel, metatagger, om siden egner seg for EM, om den har JSON-LD, og stiene i JSON-LD. |
| `{ type: 'evaluate', spec }` | `Evaluation` eller `{ error }` | Treff og verdier per felt, og forhåndsvisning i Firefox. |
| `{ type: 'pageHtml' }` | `PageHtml` | Adressen og sidens HTML slik den er nå (etter at sidens skript har kjørt), uten utvidelsens overlegg. Sendes til motoren. |
| `{ type: 'highlight', selector }` | `true` | Markerer treff med blå ramme; tom selektor fjerner markeringen. |
| `{ type: 'pick', requestId, mode, hint }` | `true` | Starter elementvelgeren (`mode`: `'single'` eller `'similar'`). `hint` er hjelpeteksten nederst på siden, på språket i panelet. |
| `{ type: 'cancelPick' }` | `true` | Avbryter elementvelgeren. |

Resultatet av elementvelgeren kommer tilbake som egen melding med `runtime.sendMessage` (`ContentToPanel`), fordi brukeren kan bruke lang tid:

| Melding | Innhold |
|---|---|
| `{ type: 'picked', requestId, candidates, attributes, text, tag }` | Selektorforslag, verdibærende attributter, tekst (inntil 300 tegn) og tagg. |
| `{ type: 'pickCancelled', requestId }` | Brukeren trykket Esc. |

`requestId` knytter svaret til riktig forespørsel; bare én velger kan være aktiv om gangen.

**Hvilken fane.** `activeTab()` bruker den aktive fanen i panelets eget vindu (`currentWindow`). Er det utvidelsens egen side (panelet åpnet som vanlig fane, f.eks. i tester), brukes den sist brukte aktive nettsidefanen i et vanlig vindu.

**Oppdatering.** Panelet lytter på `tabs.onActivated` og `tabs.onUpdated` og henter sideinformasjon på nytt. Evalueringen kjøres med 200 ms forsinkelse etter hver endring, motoren med 500 ms. Motoren kjøres med translatorfilen uten testcaser, så en ny testcase gir ingen ny kjøring.

## 7. Lagring

`browser.storage.local`:

| Nøkkel | Innhold |
|---|---|
| `projects` | `Record<translatorID, Project>` |
| `currentId` | ID-en til prosjektet som sist var åpent |
| `creatorName` | Sist brukte navn i *Ditt navn* |
| `language` | Språkvalget: `auto`, `en` eller `nb` |
| `claudeBridge` | Tilkoblingskode, port, modell og om siden skal sendes med |

```ts
interface Project {
  spec: TranslatorSpec;
  tests: TestCase[];
  code?: CodeState;                     // koden når den redigeres direkte, og slik den ble åpnet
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
| `tests/importer.test.ts` | Rundtur med innbakte innstillinger; `*/` i verdier; oppdagelse av håndredigering; at **generer → importer → generer gir byte-identisk kode** (med og uten EM); håndskrevne mønstre og advarsler; nytt hode og nye tester rundt uendret kode; `indexOf`-betingelser; syntaksfeil. |
| `tests/partial.test.ts` | Delvis redigering: at bare verdien som endres, skrives om; legge til og fjerne felt, hjelpefunksjoner og tabeller; avvisninger; Windows-linjeskift; mønstrene fra 0.6.0; XPath. |
| `tests/claude.test.ts` | Tolkning og innsetting av forslag, og broen med en etterligning av Claude Code: tilgang, feil og avbrudd. |
| `tests/corpus.test.ts` | Importøren og delvis redigering på alle web-translatorene i zotero/translators. Hoppes over uten `ZOTERO_TRANSLATORS=<klone>`; se [analysen](analyse-zotero-translators.md#kontroll). |
| `tests/i18n.test.ts` | Språkvalget, og at begge språkene har de samme tekstene. |
| `tests/docs.test.ts` | At lenker og ankere i dokumentasjonen virker, og at hvert dokument finnes på begge språk. |
| `tests/selector.test.ts` | Filtrering av klasser; entydige og generaliserte selektorer; kandidater; metatagger. |
| `tests/features.test.ts` | Funksjonene fra 0.5.0: maler (også valgfrie deler), tabeller (behold/tom, navnekollisjoner), datoformatering, JSON-LD (`@graph`, lister, ugyldig JSON), betingelser (også negert), personer og emneord fra én verdi med opprydding, notater (escaping, flere notater), kilder som ikke er valgt ennå, migrering fra versjon 2. Kjører koden i sandkassen, sammenligner med forhåndsvisningen og tester rundturen med og uten EM på ett samleoppsett med testsiden `jsonld.html`. |
| `tests/robustness.test.ts` | Selektorsjekken: hvilke selektorer som tas med, treff per side, «Gjelder for», ugyldige selektorer og etiketter. |
| `tests/examples.test.ts` | Oppsett som gjenskaper translatorene for **Regjeringen.no, Stortinget og Lovdata** (typeregler, flere vedlegg, etiketter, alle treff, ignorerte elementer, reservekilder). Kjører koden mot testsider, sammenligner med forhåndsvisningen, kontrollerer konkrete verdier og tester rundturen gjennom importøren, med og uten EM. Med `BUILD_EXAMPLES=1` skrives filene i `examples/` på nytt. |
| `tests/harness.ts` | Et minimalt Zotero-sandkassemiljø: `Zotero.Item`, `text`, `attr`, `ZU` (fra `zu.ts`), `Zotero.selectItems`, `requestDocument` (fra fixturer) og en etterligning av Embedded Metadata. Kjører generert kode med `new Function` og samler lagrede elementer. |
| `tests/specs.ts` | Et felles eksempeloppsett for en rapportside, og hjelperne `field()` og `sel()`. |
| `tests/exampleSpecs.ts` | Oppsettene for Regjeringen.no, Stortinget og Lovdata, delt av `examples.test.ts` og `robustness.test.ts`. |
| `tests/fixtures/` | `report.html` (enkeltside), `list.html` (listeside), `jsonld.html` (JSON-LD med `@graph`), testsider med samme struktur som regjeringen.no (NOU, rundskriv, nyhet), stortinget.no (innstilling) og lovdata.no (lov), og `lovdata-dom.html`, et forkortet utdrag av HR-2021-2580-A fra lovdata.no (rettsavgjørelser er ikke vernet etter åndsverkloven § 14; sammendraget er skrevet for testen). |

**Kontroller utover enhetstestene.** Før større endringer i generatoren er det nyttig å:

- kjøre ESLint-oppsettet i en klone av [zotero/translators](https://github.com/zotero/translators) på eksemplene med `npm run lint-examples -- <klone>` (i klonen: `npm ci`; linteren trenger minst to commits i historikken, så bruk `--depth 2` eller mer), eller på en annen fil med `npx eslint "Fil.js"` i klonen;
- kjøre `tests/corpus.test.ts` mot en klone av zotero/translators;
- teste utvidelsen i en ekte nettleser, f.eks. med Playwright og `--load-extension` i Edge (`channel: 'msedge'`). Panelet kan åpnes som vanlig side (`chrome-extension://<id>/sidepanel.html`) i et eget vindu; se `activeTab()` i [kapittel 6](#6-meldinger-mellom-panel-og-side).
- teste mot de ekte nettstedene: legg et oppsett inn som prosjekt i `storage.local` via tjenestearbeideren, åpne en ekte side og les forhåndsvisningen i panelet. Slik ble 0.3.0 kontrollert mot regjeringen.no, stortinget.no og lovdata.no;
- teste motoren direkte: åpne `sidepanel.html` som fane, lag en `<iframe src="/engine.html">`, og send `{ type: 'run', id, code, url, html, expected }` med `postMessage`. Svar på `http`-meldinger med `fetch()`. Slik ble 0.4.0 kontrollert med de håndskrevne translatorene for Regjeringen.no, Stortinget og Lovdata mot de ekte sidene.

Motoren kjøres ikke i enhetstestene, fordi den trenger en ekte nettleser (sandkasseside, `DOMParser`, XPath). `tests/harness.ts` er fortsatt en forenklet sandkasse for rask testing av den genererte koden.

### Eksempelfilene

`examples/` inneholder translatorene fra `tests/examples.test.ts` som ferdige filer med innbakte innstillinger. De lages på nytt med:

```bash
BUILD_EXAMPLES=1 npx vitest run tests/examples.test.ts
```

Gjør dette når generatoren endrer form, og kontroller filene med zotero/translators' ESLint-oppsett.

### Zoteros egne verktøy og agent-skills

zotero/translators har verktøy og agent-skills (`.agent/skills/`) for å undersøke sider, fange API-er, lage testcaser og verifisere translatorer. De er beskrevet i [Zoteros translatorer](zotero-translatorer.md#13-verktøy-og-agent-skills). Utvidelsens genererte filer kan brukes direkte med dem, f.eks. `node .bin/create-test.mjs "Fil.js" --url …` for nøyaktige testcaser og `node .bin/run-tests.mjs "Fil.js"` for testkjøring.

## 10. Skript

| Kommando | Beskrivelse |
|---|---|
| `npm run update-schema` | Henter `schema.json` fra [zotero/zotero-schema](https://github.com/zotero/zotero-schema) og skriver et nedkortet utdrag til `src/assets/schema.json`. Tar valgfritt en lokal fil: `node scripts/update-schema.mjs sti/til/schema.json`. Språkene som tas med, står i `LOCALES` i skriptet. |
| `npm run update-engine` | Henter Zoteros motor på nytt: kloner zotero/translate (med zotero/utilities) og zotero/translators, og kopierer skriptene til `public/engine/zotero/`, testsammenligningen til `src/vendor/zotero/`, og skjemaet (siste fra zotero/zotero-schema, bare engelsk), datoformatene, Embedded Metadata og RDF til `data.js`. Commit-ene står i `public/engine/zotero/VERSIONS.json`. Tar valgfritt lokale kloner: `node scripts/update-engine.mjs <translate> <translators> [schema.json]`. Kommer det nye skript i zotero/translate, må listen `SCRIPTS` i skriptet og `public/engine.html` oppdateres i samme rekkefølge som `example/index.html`. |
| `npm run lint-examples -- <sti>` | Kopierer filene i `examples/` inn i en klone av zotero/translators, kjører deres ESLint-oppsett og fjerner filene igjen. |
| `node scripts/release-notes.mjs [tagg]` | Skriver teksten til en utgivelse, fra endringsloggen på begge språk. Feiler hvis taggen ikke stemmer med versjonen. |
| `npm run site` | Bygger nettstedet i `_site`, se [Nettstedet](#nettstedet). |
| `node scripts/make-icons.mjs` | Tegner ikonene (16, 32, 48, 96 og 128 px) til `public/icon/`, uten avhengigheter. |

## 11. Bygge og publisere

```bash
npm run build          # .output/chrome-mv3
npm run build:edge     # .output/edge-mv3
npm run build:firefox  # .output/firefox-mv3
npm run zip            # .output/*-chrome.zip, for Chrome Web Store
npm run zip:edge       # .output/*-edge.zip, for Microsoft Edge Add-ons
npm run zip:firefox    # .output/*-firefox.zip og kildekodearkiv, for addons.mozilla.org
```

- **Versjonsnummer** hentes fra `version` i `package.json`.
- **Firefox:** utvidelses-ID-en er `zotero-translator-generator@sstraume97.github.io` (`browser_specific_settings.gecko.id` i `wxt.config.ts`). Laveste versjon er 128. `data_collection_permissions` er satt til `none`, som addons.mozilla.org krever for nye utvidelser.
- **Manifestets beskrivelse** er lokalisert i `public/_locales/{en,nb}/messages.json`.
- **Firefox-bygget** er uten motoren (`public/engine*` og `engine-main.js`), se [Zoteros motor](#zoteros-motor).
- **Lisenser:** `wxt.config.ts` legger `LICENSE.txt` og `THIRD-PARTY-LICENSES.txt` (laget fra `package-lock.json`) i hvert bygg.
- **CI:** `.github/workflows/ci.yml` kjører typesjekk, tester og bygg for Chrome og Firefox ved push til `main` og i pull requests. Jobben `lint-examples` kjører zotero/translators' ESLint-oppsett på `examples/`.
- **Utgivelser:** `.github/workflows/release.yml`, se [Slik lages en ny versjon](#slik-lages-en-ny-versjon).

### Nettstedet

[Nettstedet](https://sstraume97.github.io/Zotero-Translator-Generator/nb/) bygges av `scripts/build-site.mjs` fra Markdown-filene i repoet, på begge språk, så dokumentasjonen bare skrives ett sted. Forsiden, menyene og listen over sider ligger i `site/content.mjs`, og stilen og søket i `site/style.css` og `site/site.js`. `.github/workflows/pages.yml` publiserer det når noe det er laget av, endres på `main`. Kilden under *Settings → Pages* må være *GitHub Actions*.

Diagrammer skrives i [Mermaid](https://mermaid.js.org/) i kodeblokker merket `mermaid`, med `accTitle` og `accDescr` for dem som ikke kan se dem. GitHub tegner dem selv. Til nettstedet tegnes de når det bygges, så ingenting ekstra lastes inn, og utseendet ligger i `site/style.css` (`.diagram`). Hold dem loddrette (`flowchart TD`), så de får plass på en telefon. `site/fonts/schibsted-grotesk.json` har bredden på bokstavene i nettstedets skrift, slik at boksene passer til teksten; den lages med `npx mermaid font-table`. Bare flytskjemaer er satt opp; andre typer trenger sin egen pakke, `@mermaid-js/diagram-…`.

Et nytt dokument må legges til i `PAGES` i `site/content.mjs`, på samme plass i begge språk. `tests/site.test.ts` sjekker at alle dokumentene er med, at alle lenker virker, og at koden i eksempelet på forsiden er den generatoren skriver.

### Nettleserbutikkene

Pakkene fra en utgivelse kan lastes opp i Chrome Web Store, Microsoft Edge Add-ons og addons.mozilla.org. Det gjøres for hånd og er ikke gjort ennå. addons.mozilla.org ber også om kildekoden (`*-sources.zip`), fordi koden er bygd og komprimert.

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

Alle vesentlige endringer føres i [endringsloggen](CHANGELOG.md), på engelsk i `CHANGELOG.md` og på norsk i `docs/nb/CHANGELOG.md`, etter [Keep a Changelog](https://keepachangelog.com/no/1.1.0/). Endringer føres under *Ikke utgitt* etter hvert som de gjøres, gruppert som *Lagt til*, *Endret*, *Rettet*, *Fjernet* og *Sikkerhet*.

### Slik lages en ny versjon

1. Flytt punktene under *Ikke utgitt* i begge endringsloggene til en ny overskrift med versjonsnummer og dato, og oppdater sammenligningslenkene nederst i filene.
2. Øk versjonen i `package.json` og `package-lock.json`:

   ```bash
   npm version minor --no-git-tag-version    # eller patch / major
   ```

3. Kontroller teksten til utgivelsen:

   ```bash
   node scripts/release-notes.mjs
   ```

4. Commit, og få endringen inn i `main`.
5. Merk versjonen på `main`. Enten med git:

   ```bash
   git tag v0.7.0 && git push origin v0.7.0
   ```

   eller på GitHub: **Releases → Draft a new release**, skriv `v0.7.0` som ny tagg på `main`, la teksten stå tom og velg **Publish release**.

Taggen starter arbeidsflyten `release.yml`. Den kontrollerer at taggen stemmer med versjonen, kjører typesjekk og tester, bygger pakkene for Chrome, Edge og Firefox og kildekodearkivet, og publiserer dem med sjekksummer og teksten fra endringsloggen. Arbeidsflyten kan også startes for hånd under **Actions → Release → Run workflow**. Da bygges pakkene uten at noe publiseres.

Kontroller til slutt at versjonsnummeret nederst i panelet stemmer med den nye versjonen.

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
8. Dokumentasjon på begge språk: brukerveiledningen (5.3), referansen for generert kode (6) og eventuelt redigering av eksisterende translatorer (6).

### Ny kildetype eller nytt attributt

Samme mønster som over: `ValueSource` → `sourceExpr` (eventuelt med en hjelpefunksjon som `LABEL_HELPER`, tatt med via en `uses…`-funksjon i `generateTranslator`) → `readSource` → `parseValue` (og `HELPERS` for hjelpefunksjonen) → `sourceUses` i `robustness.ts` → `SourceEditor` i `mapping.tsx` → `migrateSpec` hvis modellen får nye påkrevde felt.

### Ny hjelpefunksjon i den genererte koden

Eksempler: `fillTemplate`, `formatDate` og `getJSONLD`.

1. Skriv funksjonen som en konstant (`*_HELPER`) i `generator.ts`, og ta den med i `generateTranslator()` bare når den brukes (`uses…(spec)`, som går gjennom `allSources()` eller `allTransforms()`).
2. Speil den nøyaktig i `evaluate.ts`, og legg navnet til i `HELPERS` i `importer.ts`, slik at funksjonen ikke gir advarselen *Hjelpefunksjoner*.
3. Kontroller at koden går gjennom zotero/translators' ESLint (bl.a. `camelcase`, `quote-props`, `brace-style: stroustrup`, `no-lone-blocks`, ubrukte parametre med `_`), f.eks. ved å bruke den i et eksempel og kjøre `npm run lint-examples`.

### Ny betingelse for typeregler

`RuleCondition` → `conditionExpr` i `generator.ts` → `conditionMatches` i `evaluate.ts` → `parseCondition` i `importer.ts` → `newCondition` og skjemaet i `rules.tsx`.

### Nytt språk i grensesnittet

1. Legg til et nytt objekt av typen `Strings` i `i18n.ts`, legg det til i `Language`, `strings` og `resolveLanguage`, og i listen nederst i `App.tsx`.
2. Legg språkkoden til `LOCALES` i `scripts/update-schema.mjs`, kjør `npm run update-schema`, og utvid `setSchemaLocale`.
3. Legg til `public/_locales/<kode>/messages.json`.

### Oppdatere Zotero-skjemaet

`npm run update-schema`, kjør testene og commit `src/assets/schema.json`. Kjør også `npm run update-engine`, så motoren bruker samme skjema.

### Oppdatere Zoteros motor

`npm run update-engine`, bygg, og kontroller forhåndsvisning og *Kjør alle tester* i Edge eller Chrome (se [kapittel 9](#9-tester)). Commit `public/engine/` og `src/vendor/zotero/`.

## 14. Konvensjoner

- **Kode og kommentarer** skrives på engelsk; brukerrettet tekst går gjennom `i18n.ts`.
- **Generert kode** skal følge zotero/translators: tabulatorinnrykk, enkle anførselstegn, strukturen i `.bin/templates/web.js`, ingen utdaterte funksjoner (`ZU.doGet`, `ZU.processDocuments`).
- **Generator og forhåndsvisning** skal gi samme resultat; testen «produces code that yields the same item as the live preview» skal alltid passere.
- **Importøren** skal kunne lese alt generatoren lager, uten advarsler.
- **Dokumentasjonen** er på engelsk i `docs/` og på norsk i `docs/nb/`. Engelsk er primærspråket, og kapitlene er de samme i begge.
- **Linjeskift** er LF i repoet (`.gitattributes`).

## 15. Lisens og tredjepartsinnhold

Utvidelsen er lisensiert under GNU Affero General Public License, versjon 3 eller senere (AGPL-3.0-or-later), samme lisens som Zotero. Den fullstendige lisensteksten står i [LICENSE](../../LICENSE).

**Lisensmerknader.** Følgende er på plass, og skal holdes ved like:

- Hver kildefil (`src/`, `scripts/`, `tests/`, `wxt.config.ts`) starter med en merknad på denne formen, som FSF anbefaler:

  ```ts
  // SPDX-License-Identifier: AGPL-3.0-or-later
  // Copyright (C) 2026 Sondre Bogen-Straume
  ```

  Nye filer skal få samme merknad. Bidragsytere kan legge til egen copyright-linje.
- Sidepanelet viser nederst en merknad med opphavsrett, at programmet gis uten garanti, lisensen og lenke til kildekode og lisens («Appropriate Legal Notices», AGPL § 0 og § 5 d).
- `package.json` har `"license": "AGPL-3.0-or-later"`.

**Distribusjon.** AGPL krever at mottakere av programmet kan få tilgang til den tilsvarende kildekoden (§ 6). Publiseres utvidelsen (f.eks. i en nettleserbutikk), må kildekoden være tilgjengelig for mottakerne, f.eks. ved at GitHub-repoet er offentlig eller ved at kildekodearkivet (`npm run zip:firefox` lager et) gjøres tilgjengelig. Kildekodearkivet følger med hver utgivelse, og lenken i panelet peker på GitHub-repoet.

**Varemerker.** Zotero er et varemerke for Corporation for Digital Scholarship. Prosjektet er uavhengig og ikke tilknyttet eller godkjent av Zotero.

**Tredjepartsinnhold:**

- `src/assets/schema.json` er et utdrag av [zotero/zotero-schema](https://github.com/zotero/zotero-schema), som Zotero publiserer for bruk i tredjepartsapplikasjoner.
- `public/engine/zotero/` og `src/vendor/zotero/` er Zoteros egen kode, uendret: [zotero/translate](https://github.com/zotero/translate), [zotero/utilities](https://github.com/zotero/utilities), og translatorene Embedded Metadata og RDF fra [zotero/translators](https://github.com/zotero/translators). Opphavsretten tilhører Corporation for Digital Scholarship og Center for History and New Media ved George Mason University, og koden er lisensiert under AGPL-3.0 eller senere, samme lisens som utvidelsen. Lisensteksten følger med (`COPYING`), og commit-ene står i `VERSIONS.json`. Kildekoden er tilgjengelig i repoene over og i dette repoet. Unntakene er `xregexp-all.js` i zotero/utilities (MIT) og RDF-filene i `src/rdf/`, som bygger på rdflib.js og Tabulator (W3C- og MIT-lisens); begge er forenlige med AGPL.
- Translatorene utvidelsen lager, får Zoteros AGPL-lisensblokk (se [Referanse for generert kode](generert-kode.md#3-lisensblokken)).
- Avhengigheter: Preact, acorn, acorn-walk og CodeMirror med Lezer (alle MIT, forenlig med AGPL).
