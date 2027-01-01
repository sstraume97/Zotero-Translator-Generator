# Zoteros translatorer: det som støttes

[English](../zotero-translators.md) · **Norsk**

Dette dokumentet er en samlet referanse over hva Zoteros translatorsystem støtter. Det dekker translatortyper, filformat, API-et translatorkoden har tilgang til, og konvensjonene i [zotero/translators](https://github.com/zotero/translators). Hva *utvidelsen* dekker av dette, står i [Støtte og veikart](stotte-og-veikart.md).

Kildene er Zoteros dokumentasjon ([zotero/zotero-docs](https://github.com/zotero/zotero-docs/tree/main/content/dev)), typedefinisjonene i `index.d.ts` i zotero/translators, repoets `AGENTS.md` og agent-skillene i `.agent/skills/`, samt koden i translatorene selv (tall for bruk i repoet er fra september 2026).

## Innhold

1. [Fire typer translatorer](#1-fire-typer-translatorer)
2. [Filformatet](#2-filformatet)
3. [Hvordan Zotero velger translator](#3-hvordan-zotero-velger-translator)
4. [Web-translatorer](#4-web-translatorer)
5. [Elementer: felt, personer, emneord, notater og vedlegg](#5-elementer-felt-personer-emneord-notater-og-vedlegg)
6. [Hjelpefunksjoner](#6-hjelpefunksjoner)
7. [HTTP-forespørsler](#7-http-forespørsler)
8. [Kalle andre translatorer](#8-kalle-andre-translatorer)
9. [Import-, eksport- og søketranslatorer](#9-import--eksport--og-søketranslatorer)
10. [Øvrig API](#10-øvrig-api)
11. [Testcaser](#11-testcaser)
12. [Konvensjoner i zotero/translators](#12-konvensjoner-i-zoterotranslators)
13. [Verktøy og agent-skills](#13-verktøy-og-agent-skills)
14. [Kilder](#14-kilder)

---

## 1. Fire typer translatorer

| Type | Bit | Oppgave | Påkrevde funksjoner |
|---|---|---|---|
| Import | 1 | Leser et filformat (RIS, BibTeX, JSON, XML …) og lager elementer | `detectImport()`, `doImport()` |
| Eksport | 2 | Skriver elementer til et filformat | `doExport()` |
| Web | 4 | Henter metadata fra en nettside | `detectWeb(doc, url)`, `doWeb(doc, url)` |
| Søk | 8 | Slår opp et element fra en identifikator (DOI, ISBN, PMID …) via en ekstern tjeneste | `detectSearch(items)`, `doSearch(items)` |

`translatorType` i hodet er summen av bitene. RIS og BibTeX er både import og eksport (3); COinS er både eksport og web (6). En søketranslator er *ikke* for nettsteder med søkesider; det er web-translatorer som returnerer `'multiple'`.

## 2. Filformatet

En translatorfil har tre deler: et JSON-hode, JavaScript-koden og testcasene.

### Hodet

| Nøkkel | Innhold |
|---|---|
| `translatorID` | Stabil GUID. Brukes til automatiske oppdateringer og når andre translatorer kaller denne. Ny GUID ved kopiering av en translator. |
| `label` | Navnet. |
| `creator` | Forfatteren eller forfatterne. |
| `target` | Web: regulært uttrykk for adressene. Bare domene: avslutt med `/`, så proxy-adresser ikke treffer (Zotero fjerner proxy-delen selv). Tom target = alle sider (brukes av generelle translatorer som DOI, med høyt prioritetstall). Import/eksport: filendelsen (`bib`, `ris`). |
| `minVersion` / `maxVersion` | Laveste og høyeste Zotero-versjon. Normalt `"5.0"` og `""`. |
| `priority` | Lavere tall vinner (se [kapittel 3](#3-hvordan-zotero-velger-translator)). |
| `configOptions` | Valgfritt. Brukes av import/eksport: `dataMode` (`"rdf/xml"` → `Zotero.RDF`, `"xml/dom"` → `Zotero.getXML()`), `getCollections` (eksport får samlinger), `async` (asynkron eksport), `noteTranslator`. |
| `displayOptions` | Valgfritt, eksport: `exportCharset`, `exportNotes`, `exportFileData`, `exportTags` gir valg i eksportdialogen; enkelte translatorer har egne (f.eks. `useJournalAbbreviation`). |
| `inRepository` | `true` for translatorer som distribueres fra zotero/translators. |
| `translatorType` | Summen av typebitene. |
| `browserSupport` | Miljøer translatoren virker i: `g` Gecko/Firefox, `c` Chrome/Chromium, `s` Safari, `i` Internet Explorer, `b` bookmarklet, `v` translation-server (bl.a. Wikipedias Citoid). `"gcsibv"` brukes av 623 av ca. 700 translatorer. |
| `lastUpdated` | UTC-tidspunkt `ÅÅÅÅ-MM-DD TT:MM:SS`. Må oppdateres ved *hver* kodeendring; Zotero bruker det til å avgjøre om en translator skal oppdateres. |

Etter hodet følger lisensblokken. Translatorer i zotero/translators har GNU Affero General Public License, versjon 3 eller senere.

### Testcasene

```js
/** BEGIN TEST CASES **/
var testCases = [ … ]
/** END TEST CASES **/
```

Innholdet er streng JSON (doble anførselstegn, ingen avsluttende komma, ingen kommentarer). Se [kapittel 11](#11-testcaser).

## 3. Hvordan Zotero velger translator

1. Zotero prøver `target` for alle web-translatorer mot adressen (uten proxy).
2. Translatorene som passer, prøves i prioritetsrekkefølge (lavest tall først). `detectWeb` kjøres; returnerer den `false`, prøves neste.
3. Den første som returnerer en elementtype eller `'multiple'`, blir brukt, og Zotero-ikonet i nettleseren viser typen.

Retningslinjer for `priority` på web-translatorer:

| Prioritet | Bruk |
|---|---|
| 100 | Ett bestemt nettsted (target med domene) |
| 150 | Flere tidsskrifter på underdomener med likt oppsett |
| 200 | Flere tidsskrifter på underdomener med noe ulikt oppsett |
| 250 | Publiseringssystem/bibliotekkatalog uten fast domene, med svært sikker gjenkjenning |
| 260 | Som over, med nokså sikre (mest URL-baserte) sjekker |
| 270 | Som over, med generelle URL-sjekker (fare for falske treff) |
| 300+ | Translatorer som kjøres på alle sider, i rekkefølge etter metadatakvalitet (unAPI 300, COinS 310, Embedded Metadata 320, DOI 400) |

## 4. Web-translatorer

### `detectWeb(doc, url)`

Returnerer en elementtype (`'journalArticle'`, `'report'` …), `'multiple'` for sider med flere elementer, eller `false`. Funksjonen bør være rask og ikke gjøre nettverkskall.

### `doWeb(doc, url)`

Inngangspunktet når brukeren lagrer. Kan være `async`. Standardformen fra malen `.bin/templates/web.js`:

```js
async function doWeb(doc, url) {
	if (detectWeb(doc, url) == 'multiple') {
		let items = await Zotero.selectItems(getSearchResults(doc, false));
		if (!items) return;
		for (let url of Object.keys(items)) {
			await scrape(await requestDocument(url));
		}
	}
	else {
		await scrape(doc, url);
	}
}
```

### Viktige egenskaper ved miljøet

- Translatoren får en **statisk kopi** av dokumentet. Den kan ikke klikke, kjøre sidens egne skript eller vente på innhold som lastes senere. Innhold som hentes med JavaScript etter sideinnlasting, må hentes fra nettstedets API med `requestJSON()` o.l.
- `fetch()` og `XMLHttpRequest` er ikke tilgjengelige; bruk `request*()` ([kapittel 7](#7-http-forespørsler)).
- **`Zotero.selectItems(items)`** viser Zoteros valgliste. `items` er et objekt `{ id: tittel }`; returnerer de valgte, eller `null`/`false` ved avbrudd.
- **`Zotero.monitorDOMChanges(node, config?)`** ber Zotero kjøre gjenkjenningen på nytt når en del av siden endres. Brukes på sider som bygges med JavaScript (enkeltsideapplikasjoner). 58 translatorer bruker den, typisk `Z.monitorDOMChanges(doc.querySelector('app-root'))` i `detectWeb`.

## 5. Elementer: felt, personer, emneord, notater og vedlegg

```js
let item = new Zotero.Item('report');
item.title = '…';
item.complete();
```

`item.complete()` lagrer elementet. Et element som ikke fullføres, forkastes. En translator kan lagre flere elementer.

### Felt

- Hvilke felt som finnes, avhenger av elementtypen. Oversikten står i Zoteros skjema ([zotero/zotero-schema](https://github.com/zotero/zotero-schema)) og i `index.d.ts`.
- Mange felt er **typespesifikke utgaver av et basisfelt**: `institution` (rapport), `university` (avhandling) og `label` (lydopptak) har basisfeltet `publisher`; `nameOfAct` (statutt), `caseName` (sak) og `subject` (e-post) har basisfeltet `title`; `dateEnacted`/`dateDecided` har `date`; `reportNumber`, `billNumber` osv. har `number`.
- **`extra`**: fritekst. Linjer på formen `Nøkkel: verdi` tolkes av Zotero og citeproc som ekstra CSL-felt (f.eks. `Original Date: 1905`).
- **`accessDate`**: settes automatisk til lagringstidspunktet når elementet har `url`.
- **`libraryCatalog`**: settes automatisk til translatorens navn hvis det ikke er satt (unntatt for nettsider).
- **`url`**: bør normalt være sidens adresse eller en permanent lenke.

### Personer (`creators`)

```js
item.creators.push({ firstName: 'Kari', lastName: 'Nordmann', creatorType: 'author' });
item.creators.push(ZU.cleanAuthor('Nordmann, Kari', 'author', true));
item.creators.push({ lastName: 'Helsedirektoratet', creatorType: 'author', fieldMode: 1 });
```

`fieldMode: 1` betyr ett navnefelt (institusjoner). Gyldige roller avhenger av elementtypen (`author`, `editor`, `contributor`, `translator`, `seriesEditor`, `sponsor`, `counsel` …; 29 i alt).

### Emneord (`tags`)

Strenger eller objekter: `item.tags.push('Autisme')` eller `item.tags.push({ tag: 'Autisme' })`.

### Notater (`notes`)

```js
item.notes.push({ note: '<h2>Henvisninger</h2><p>…</p>' });
```

Notatet er HTML. Tekst fra siden må escapes (`ZU.htmlSpecialChars`).

### Vedlegg (`attachments`)

| Egenskap | Betydning |
|---|---|
| `url` | Adressen filen hentes fra. |
| `document` | Et allerede lastet dokument; brukes for øyeblikksbilde av siden uten ny nedlasting (`{ title: 'Snapshot', document: doc }`). |
| `path` | Filsti (bare import). |
| `title` | Tittel. Konvensjon: generiske titler som «Full Text PDF» og «Snapshot», uten nettstedets navn. |
| `mimeType` | `'application/pdf'`, `'text/html'` osv. Avgjør hvordan filen behandles. |
| `snapshot` | `false` lagrer en nettside bare som lenke. |
| `proxy` | `false` hindrer at Zotero legger proxy på adressen (for adresser som allerede er riktige). |

Om filer faktisk lastes ned, avhenger av brukerens innstillinger i Zotero.

### `seeAlso`

Liste over relaterte elementer; brukes sjelden i web-translatorer.

## 6. Hjelpefunksjoner

### Toppnivåfunksjoner

| Funksjon | Beskrivelse |
|---|---|
| `text(node, selector, index?)` | Tekstinnholdet i treffet, trimmet. Tom streng hvis ingen treff. `index` velger et senere treff. |
| `attr(node, selector, attribute, index?)` | Attributtverdien i treffet. |
| `innerText(node, selector, index?)` | Som `text`, men med `innerText` (tar hensyn til visning). |
| `request`, `requestText`, `requestJSON`, `requestDocument` | Se [kapittel 7](#7-http-forespørsler). |

`Z` er kortform for `Zotero`, og `ZU` for `Zotero.Utilities`.

### `Zotero.Utilities` (`ZU`)

| Område | Funksjoner |
|---|---|
| Tekst | `trimInternal`, `trim`, `superCleanString`, `cleanTags` (fjerner HTML), `unescapeHTML`, `htmlSpecialChars`, `text2html`, `capitalizeTitle(s, force)`, `capitalizeName`, `removeDiacritics`, `ellipsize`, `lpad`, `levenshtein` |
| Navn | `cleanAuthor(navn, rolle, harKomma)` |
| Identifikatorer | `cleanDOI`, `cleanISBN(s, ikkeValider?)`, `toISBN13`, `cleanISSN` |
| Datoer | `strToISO` (til `ÅÅÅÅ-MM-DD`), `strToDate`, `formatDate` |
| Adresser | `cleanURL`, `isHTTPURL`, `urlToProxy`, `urlToProper` |
| Sider | `getPageRange('12–34')` |
| Skjema | `itemTypeExists`, `fieldIsValidForType(felt, type)`, `getCreatorsForType(type)` |
| Lister | `arrayUnique`, `arrayDiff`, `arrayEquals`, `deepCopy`, `isEmpty` |
| XPath | `xpath(elementer, uttrykk, navnerom?)`, `xpathText(…)` — frarådes i ny kode; bruk selektorer |
| CSL | `itemToCSLJSON`, `itemFromCSLJSON` |
| OpenURL | `createContextObject`, `parseContextObject` |
| Utdatert | `doGet`, `doPost`, `processDocuments` — skal ikke brukes i ny kode |

## 7. HTTP-forespørsler

```js
let json = await requestJSON('https://api.example.org/items/1', { headers: { Accept: 'application/json' } });
let text = await requestText(url, { method: 'POST', body: 'a=1', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
let doc2 = await requestDocument(url);
let res = await request(url); // { status, headers, body }
```

Valg: `method`, `headers`, `body` (streng), `responseCharset`, `responseType` (`text`, `json`, `document`). Funksjonene returnerer promiser og kaster feil ved statuskoder utenfor 2xx.

## 8. Kalle andre translatorer

```js
let translator = Zotero.loadTranslator('web');          // 'web' | 'import' | 'export' | 'search'
translator.setTranslator('951c027d-74ac-47d4-a107-9c3069ab7b48');
translator.setDocument(doc);                             // web
// translator.setString(ris);                            // import
// translator.setSearch({ DOI: '10.1000/xyz' });         // search
translator.setHandler('itemDone', (_obj, item) => {
	// rett opp elementet
	item.complete();
});
await translator.translate();
```

| Metode | Beskrivelse |
|---|---|
| `setTranslator(id | ider)` | Velger translator. |
| `setDocument`, `setString`, `setSearch`, `setItems` | Inndata etter type. |
| `setHandler(type, fn)` | `itemDone` (hvert element), `done`, `error`, `select`, `translators`, `collectionDone`, `pageModified`, `debug`. |
| `getTranslators()` | Finner translatorer som passer inndataene. |
| `getTranslatorObject()` | Gir tilgang til translatorens eksporterte objekt, f.eks. for å sette `em.itemType` i Embedded Metadata før `em.doWeb(doc, url)`. |
| `translate()` | Kjører. |

Translatorer som ofte kalles:

| Translator | ID | Type |
|---|---|---|
| Embedded Metadata | `951c027d-74ac-47d4-a107-9c3069ab7b48` | Web (Highwire Press, Dublin Core, OpenGraph, PRISM, eprints, JSON-LD m.m.) |
| DOI Content Negotiation | `b28d0d42-8549-4c6d-83fc-8382874a5cb9` | Søk (DOI) |
| Crossref REST | `0a61e167-de9a-4f93-a68a-628b48855909` | Søk |
| RIS | `32d59d2d-b65a-4da4-b0a3-bdd3cfb979e7` | Import/eksport |
| BibTeX | `9cb70025-a888-4a29-a210-93ec52da40d4` | Import/eksport |
| MARC | `a6ee60df-1ddc-4aae-bb25-45e0537be973` | Import |
| CSL JSON | `bc03b4fe-436d-4a1f-ba59-de4d2d7a63f7` | Import/eksport |
| MODS | `0e2235e7-babf-413c-9acf-f27cce5f059c` | Import/eksport |
| COinS | `05d07af9-105a-4572-99f6-a8e231c0daef` | Web/eksport |
| unAPI | `e7e01cac-1e37-4da6-b078-a0e8343b0e98` | Web |

`setSearch({ DOI: … })` uten `setTranslator` lar Zotero velge søketranslator selv.

## 9. Import-, eksport- og søketranslatorer

**Import:** `Zotero.read(lengde?)` leser neste linje eller et antall tegn (`false` ved slutt). Med `configOptions.dataMode` får translatoren `Zotero.RDF` eller `Zotero.getXML()`. Samlinger lages med `new Zotero.Collection()` og `collection.complete()`. `Zotero.setProgress(prosent)` viser fremdrift.

**Eksport:** `Zotero.nextItem()` og `Zotero.nextCollection()` (med `getCollections`) itererer; `Zotero.write(tekst)` skriver. Valgene i `displayOptions` leses med `Zotero.getOption('exportNotes')` o.l.

**Søk:** `detectSearch(items)` avgjør om inndataene kan slås opp; `doSearch(items)` henter og fullfører elementer. Gyldige søkefelt: `DOI`, `ISBN`, `PMID`, `arXiv`, `identifiers`, `contextObject`, `adsBibcode`, `ericNumber`, `openAlex`.

## 10. Øvrig API

| API | Beskrivelse |
|---|---|
| `Zotero.debug(tekst, nivå?)` | Skriver til Zoteros feilsøkingslogg. |
| `Zotero.getOption(navn)` | Valg satt av den som kaller translatoren. |
| `Zotero.getHiddenPref(navn)` | Skjult innstilling i Zotero. |
| `Zotero.isBookmarklet`, `isConnector`, `isServer` | Hvilket miljø translatoren kjører i. |
| `Zotero.parentTranslator` | ID-en til translatoren som kalte denne. |
| `Zotero.done()`, `Zotero.wait()` | Eldre mekanisme for asynkron kode; nyere translatorer bruker `async`/`await`. |

## 11. Testcaser

| Type | Inndata | Forventet |
|---|---|---|
| `web` | `"url"` | Liste med elementer, eller `"multiple"` |
| `import` | `"input"` (tekst) | Liste med elementer |
| `search` | `"input"` (objekt, f.eks. `{ "DOI": "…" }`) | Liste med elementer |

- `"defer": true` venter før testen kjøres, for sider som bygges etter innlasting (brukt i ca. 230 testcaser).
- Eksporttester støttes ikke av den automatiske testkjøringen.
- Testene lages med verktøy, ikke for hånd: *Testing*-fanen i Scaffold, eller `node .bin/create-test.mjs` i zotero/translators.
- Zotero kjører alle testene daglig for å oppdage nettsteder som har endret seg.
- Minst én test for en enkeltside og én for en listeside (hvis støttet) forventes ved innsending.

## 12. Konvensjoner i zotero/translators

- **Analyse av nettstedet:** ikke hent sider med curl/WebFetch (moderne sider gir uleselig, JavaScript-generert HTML). Bruk nettleserbaserte verktøy (`inspect-page`, `capture-api`).
- **Fremgangsmåte, i prioritert rekkefølge:** (1) Embedded Metadata når siden har `citation_*`/Dublin Core/god JSON-LD, med retting i `itemDone`; (2) DOI-oppslag; (3) nettstedets API; (4) skraping av HTML som siste utvei; (5) kombinasjoner.
- **Selektorer:** unngå klasser som ser presentasjonsmessige eller genererte ut (`.text-bold`, hash-klasser).
- **Kode:** kortfattet; mange translatorer er 50–100 linjer, og over 1 000 linjer er et faresignal. `detectWeb`/`getSearchResults`/`doWeb`/`scrape` etter malen.
- **Vedlegg:** generiske titler («Full Text PDF», «Snapshot»); øyeblikksbilde med `document: doc`.
- **`lastUpdated`** oppdateres ved hver endring (`node .bin/update-metadata.mjs`).
- **Lint** med repoets ESLint-oppsett (`npm run lint`), som bl.a. kontrollerer hodet, testcasene og ubrukte variabler.
- **Slettede translatorer:** ID-en føres i `deleted.txt`, og tallet på første linje økes; ellers blir en død translator liggende hos brukerne.
- **Pull request** fra egen gren, med kort beskrivelse.

## 13. Verktøy og agent-skills

**Scaffold** er Zoteros innebygde editor (*Verktøy → Utvikler → Translator Editor*): kode, metadata, kjøring av `detectWeb`/`doWeb` mot en side, og oppretting og kjøring av testcaser.

zotero/translators har kommandolinjeverktøy i `.bin/` og **agent-skills** i `.agent/skills/` (også `.agents/skills/` og `.claude/skills/`), som beskriver arbeidsflyten for KI-assistenter og mennesker:

| Skill | Formål | Verktøy |
|---|---|---|
| `develop-web-translator` | Lage web-translator: samle informasjon, analysere nettstedet, velge fremgangsmåte, initialisere, skrive kode, lage tester, verifisere | `init-translator.mjs --type web` |
| `develop-import-translator` | Lage import-translator | `init-translator.mjs --type import` |
| `develop-export-translator` | Lage eksport-translator | `init-translator.mjs --type export` |
| `develop-search-translator` | Lage søketranslator (identifikatoroppslag) | `init-translator.mjs --type search` |
| `inspect-page` | Undersøke en side i ekte nettleser: skjermbilde, metatagger (inkl. JSON-LD og COinS), tilgjengelighetstre, teste selektorer og JavaScript | `inspect-page.mjs <url> [--selector …] [--eval …]` |
| `capture-api` | Fange nettverkstrafikk og lage en OpenAPI-beskrivelse av nettstedets API | `capture-har.mjs <url>` |
| `create-test` | Lage eller oppdatere testcaser ved å kjøre translatoren mot ekte sider | `create-test.mjs <fil> --url <url>` |
| `verify-translator` | Oppdatere `lastUpdated`, linte, kjøre testene (med Zotero Connector i Chrome), håndtere `deleted.txt`, lage PR | `update-metadata.mjs`, `npm run lint`, `run-tests.mjs` |

Verktøyene bruker ekte Chrome. For nettsteder bak Cloudflare eller lignende må `--headed` brukes, ellers feiler alle tester med «Detection failed».

## 14. Kilder

- [Zotero: Translators](https://www.zotero.org/support/dev/translators) og [Writing Translator Code](https://www.zotero.org/support/dev/translators/coding)
- [zotero/zotero-docs: dev/translators](https://github.com/zotero/zotero-docs/tree/main/content/dev) (bl.a. `translators.md`, `translators/coding.md`, `translators/priority.md`, `translators/testing.md`, `translators/functions.md`)
- [zotero/translators](https://github.com/zotero/translators): `index.d.ts`, `AGENTS.md`, `.bin/templates/`, [`.agent/skills/`](https://github.com/zotero/translators/tree/master/.agent/skills)
- [zotero/zotero-schema](https://github.com/zotero/zotero-schema): elementtyper, felt og roller
- [zotero/translate](https://github.com/zotero/translate): oversettelsesmotoren
- [Scaffold](https://www.zotero.org/support/dev/translators/scaffold)
- [Exposing metadata](https://www.zotero.org/support/dev/exposing_metadata)
- [Citoid: Creating Zotero translators](https://www.mediawiki.org/wiki/Citoid/Creating_Zotero_translators)
