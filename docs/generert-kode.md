# Referanse for generert kode

Dette dokumentet beskriver translatorfilene utvidelsen lager: filens oppbygning, hvilken kode hver innstilling gir, den innbakte innstillingsblokken og formatet på testcasene. Koden følger malen `.bin/templates/web.js` og konvensjonene i [zotero/translators](https://github.com/zotero/translators). Genererte filer er kontrollert mot ESLint-oppsettet repoet bruker ved innsending.

## Innhold

1. [Filens oppbygning](#1-filens-oppbygning)
2. [Hodet](#2-hodet)
3. [Lisensblokken](#3-lisensblokken)
4. [Funksjonene](#4-funksjonene)
5. [Felt, personer, emneord og vedlegg](#5-felt-personer-emneord-og-vedlegg)
6. [Embedded Metadata-varianten](#6-embedded-metadata-varianten)
7. [Den innbakte innstillingsblokken](#7-den-innbakte-innstillingsblokken)
8. [Testcasene](#8-testcasene)
9. [Fullstendig eksempel](#9-fullstendig-eksempel)

---

## 1. Filens oppbygning

En generert fil har disse delene, i denne rekkefølgen:

| Del | Innhold | Alltid med? |
|---|---|---|
| Hode | JSON-objekt med translatorens metadata | Ja |
| Lisensblokk | Kommentar med AGPL-lisensen og copyright-linje | Ja |
| `detectWeb` | Avgjør om og hvordan siden kan lagres | Ja |
| `getSearchResults` | Finner treffene på listesider | Bare når *Liste-/søkesider* er på og *Treff-lenker* er fylt ut |
| `doWeb` | Inngangspunktet når brukeren lagrer | Ja |
| `scrape` | Lager elementet fra én side | Ja |
| Innstillingsblokk | Innstillingene som kommentar | Bare når *Bak inn innstillingene i filen* er på |
| Testcaser | `var testCases = [...]` mellom faste markører | Ja (tom liste hvis ingen tester) |

Innrykk er tabulator, og strenger bruker enkle anførselstegn, som i zotero/translators.

## 2. Hodet

```json
{
	"translatorID": "00000000-0000-4000-8000-000000000000",
	"label": "Eksempeldirektoratet",
	"creator": "Kari Nordmann",
	"target": "^https?://(www\\.)?example\\.no/",
	"minVersion": "5.0",
	"maxVersion": "",
	"priority": 100,
	"inRepository": true,
	"translatorType": 4,
	"browserSupport": "gcsibv",
	"lastUpdated": "2026-09-23 10:00:00"
}
```

| Nøkkel | Kilde | Beskrivelse |
|---|---|---|
| `translatorID` | *Translator-ID* | Unik UUID. |
| `label` | *Navn (label)* | Navnet som vises i Zotero. |
| `creator` | *Ditt navn (creator)* | Forfatteren. |
| `target` | *Target (URL-regex)* | Regulært uttrykk for adressene translatoren vurderes for. Backslash dobles i JSON. |
| `minVersion` | Fast: `"5.0"` | Laveste Zotero-versjon. |
| `maxVersion` | Fast: `""` | Ingen øvre grense. |
| `priority` | *Prioritet* | Lavere tall vinner når flere translatorer passer. |
| `inRepository` | Fast: `true` | Som for translatorer i zotero/translators. |
| `translatorType` | Fast: `4` | Web-translator. |
| `browserSupport` | Fast: `"gcsibv"` | Gecko, Chrome, Safari, Internet Explorer, bookmarklet og translation-server (`v`, som bl.a. Wikipedias Citoid bruker). |
| `lastUpdated` | Tidspunktet koden ble laget, UTC | Format `ÅÅÅÅ-MM-DD TT:MM:SS`. Zotero bruker feltet til å avgjøre hvilken versjon som er nyest. |

I modusen *Behold den opprinnelige koden* hentes `translatorID`, `label`, `creator`, `target`, `priority` og `lastUpdated` fra panelet, mens resten av det opprinnelige hodet beholdes (se [Redigere eksisterende translatorer](redigere-eksisterende.md#5-to-måter-å-lagre-på)).

## 3. Lisensblokken

Standardblokken fra zotero/translators med GNU Affero General Public License, versjon 3 eller senere. Copyright-linjen lages av inneværende år og *Ditt navn*:

```
Copyright © 2026 Kari Nordmann
```

Lisensen gjelder translatoren som lages. Den er den samme som for selve utvidelsen (AGPL-3.0 eller senere), men copyright-linjen i translatoren gjelder den som har laget translatoren.

## 4. Funksjonene

### `detectWeb(doc, url)`

Formen avhenger av innstillingene under *Gjenkjenning*. Når både URL-mønster og element er satt, kombineres de med `&&`.

**Ingen betingelser, ingen listesider** – alle sider innenfor target er enkeltsider:

```js
function detectWeb(doc, url) {
	return 'report';
}
```

**URL-mønster** (`/rapporter/[^/?#]+`):

```js
function detectWeb(doc, url) {
	if (/\/rapporter\/[^/?#]+/.test(url)) {
		return 'report';
	}
	return false;
}
```

Skråstreker i mønsteret escapes automatisk i regex-literalen.

**URL-mønster, element og listesider:**

```js
function detectWeb(doc, url) {
	if (/\/rapporter\/[^/?#]+/.test(url) && doc.querySelector('article.publication')) {
		return 'report';
	}
	else if (getSearchResults(doc, true)) {
		return 'multiple';
	}
	return false;
}
```

**Bare listesider, ingen betingelser** – treff-lenker avgjør:

```js
function detectWeb(doc, url) {
	if (getSearchResults(doc, true)) {
		return 'multiple';
	}
	return 'report';
}
```

### `getSearchResults(doc, checkOnly)`

Samme form som i zotero/translators' mal, med selektoren fra *Treff-lenker*. Nøkkelen er lenkens fullstendige adresse; verdien er lenketeksten, som vises i Zoteros valgliste. Lenker uten adresse eller tekst hoppes over.

```js
function getSearchResults(doc, checkOnly) {
	var items = {};
	var found = false;
	var rows = doc.querySelectorAll('ul.results h3 > a');
	for (let row of rows) {
		let href = row.href;
		let title = ZU.trimInternal(row.textContent);
		if (!href || !title) continue;
		if (checkOnly) return true;
		found = true;
		items[href] = title;
	}
	return found ? items : false;
}
```

### `doWeb(doc, url)`

**Uten listesider:**

```js
async function doWeb(doc, url) {
	await scrape(doc, url);
}
```

**Med listesider** henter translatoren hver valgte side med `requestDocument` og kjører `scrape` på den:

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

Merk at sider som hentes med `requestDocument`, er den statiske HTML-en fra serveren. Innhold som nettstedet legger til med JavaScript etter at siden er lastet, finnes ikke der. Se [Feilsøking](feilsoking.md#forhåndsvisningen-er-riktig-men-listesider-gir-tomme-elementer).

### `scrape(doc, url)`

**Uten Embedded Metadata** opprettes et nytt element, feltene fylles ut, og elementet lagres:

```js
async function scrape(doc, url = doc.location.href) {
	let item = new Zotero.Item('report');
	// felt, personer, emneord, vedlegg (se kapittel 5)
	item.complete();
}
```

**Med Embedded Metadata**, se [kapittel 6](#6-embedded-metadata-varianten).

## 5. Felt, personer, emneord og vedlegg

### Kilder

Tabellen viser koden uten Embedded Metadata (direkte tilordning). Feltet heter `title` i eksemplene.

| Kilde | Kode |
|---|---|
| Element på siden, **tekst** | `item.title = ZU.trimInternal(text(doc, 'h1'));` |
| Element på siden, `href` eller `src` | `item.url = (doc.querySelector('a.permalink')?.href \|\| '');` |
| Element på siden, annet attributt | `item.date = attr(doc, 'time', 'datetime');` |
| Metatagg | `item.title = attr(doc, 'meta[name="citation_title"]', 'content');` |
| Fast verdi | `item.place = 'Oslo';` |
| Sidens URL | `item.url = url;` |

- `text()` og `attr()` er Zoteros egne hjelpefunksjoner. De returnerer tom streng når selektoren ikke treffer, og bruker det første treffet når den treffer flere.
- `href` og `src` leses fra DOM-egenskapen og ikke fra attributtet, slik at relative lenker blir fullstendige adresser.
- `ZU.trimInternal()` fjerner overflødige mellomrom og linjeskift fra teksten.
- Uten Embedded Metadata legges `item.url = url;` til automatisk hvis elementtypen har feltet `url` og det ikke er mappet.
- Felt som ikke finnes for elementtypen, utelates. Er et felt mappet flere ganger, brukes den første mappingen.

### Oppryddinger

Oppryddinger legges rundt uttrykket i rekkefølge. `X` står for uttrykket foran (f.eks. `ZU.trimInternal(text(doc, 'dd.report-number'))`).

| Opprydding | Kode |
|---|---|
| Hent ut (regex), uten gruppe | `(X.match(/IS-\d+/) \|\| [])[0] \|\| ''` |
| Hent ut (regex), med gruppe | `(X.match(/IS-(\d+)/) \|\| [])[1] \|\| ''` |
| Erstatt (regex) | `X.replace(/\s+/g, ' ')` |
| Dato → ISO | `ZU.strToISO(date) \|\| date` (verdien legges først i en variabel, se under) |
| Rens DOI | `ZU.cleanDOI(X) \|\| ''` |
| Rens ISBN | `ZU.cleanISBN(X) \|\| ''` |
| Rens ISSN | `ZU.cleanISSN(X) \|\| ''` |
| Title Case | `ZU.capitalizeTitle(X.toLowerCase(), true)` |
| Legg til foran | `'IS ' + X` |
| Legg til bak | `X + '/2024'` |

- Er `X` ikke et enkelt funksjonskall eller en variabel, settes det i parentes, slik at rekkefølgen for operatorene blir riktig.
- *Dato → ISO* bruker verdien to ganger (den opprinnelige teksten beholdes hvis Zotero ikke forstår datoen). Verdien legges derfor først i en variabel med samme navn som feltet:

```js
let date = ZU.trimInternal(text(doc, 'dd.published'));
item.date = ZU.strToISO(date) || date;
```

- Strenger escapes (`'`, `\`, linjeskift), og regex-mønstre skrives som literaler der skråstreker escapes. Et ugyldig mønster skrives i stedet som `new RegExp('…')`, slik at resten av filen fortsatt er gyldig JavaScript. Feilen oppstår da først når Zotero kjører linjen, og panelet varsler om det (se [Brukerveiledning](brukerveiledning.md#510-kode)).

### Personer

Én løkke per personrad. Rollen og navneformatet avgjør kallet:

```js
// Fornavn Etternavn
for (let creator of doc.querySelectorAll('ul.authors li.author')) {
	item.creators.push(ZU.cleanAuthor(ZU.trimInternal(creator.textContent), 'author'));
}

// Etternavn, Fornavn
for (let creator of doc.querySelectorAll('.author')) {
	item.creators.push(ZU.cleanAuthor(ZU.trimInternal(creator.textContent), 'author', true));
}

// Organisasjon / ett felt
for (let creator of doc.querySelectorAll('.author')) {
	item.creators.push({ lastName: ZU.trimInternal(creator.textContent), creatorType: 'author', fieldMode: 1 });
}
```

Med **Del på (regex)** (her `,|\bog\b`) legges en indre løkke til. Mønsteret får flagget `i` (store og små bokstaver behandles likt), og tomme deler hoppes over:

```js
for (let creator of doc.querySelectorAll('.editors')) {
	for (let name of creator.textContent.split(/,|\bog\b/i)) {
		name = ZU.trimInternal(name);
		if (name) item.creators.push(ZU.cleanAuthor(name, 'editor'));
	}
}
```

### Emneord

```js
for (let tag of doc.querySelectorAll('ul.tags a')) {
	item.tags.push(ZU.trimInternal(tag.textContent));
}
```

### Vedlegg

```js
item.attachments.push({ title: 'Snapshot', document: doc });
let pdfURL = doc.querySelector('a.download')?.href;
if (pdfURL) {
	item.attachments.push({ url: pdfURL, title: 'Full Text PDF', mimeType: 'application/pdf' });
}
```

Øyeblikksbildet bruker den allerede lastede siden (`document: doc`), slik zotero/translators anbefaler, og krever ingen ny nedlasting.

## 6. Embedded Metadata-varianten

Med *Start med Embedded Metadata* på lastes Embedded Metadata (ID `951c027d-74ac-47d4-a107-9c3069ab7b48`) inn og kjøres på siden. Elementtypen settes på EM-objektet, og dine felt legges inn i `itemDone`-håndtereren før elementet lagres. Dette er mønsteret zotero/translators anbefaler for sider med standardiserte metatagger.

```js
async function scrape(doc, url = doc.location.href) {
	let translator = Zotero.loadTranslator('web');
	// Embedded Metadata
	translator.setTranslator('951c027d-74ac-47d4-a107-9c3069ab7b48');
	translator.setDocument(doc);
	translator.setHandler('itemDone', (_obj, item) => {
		let title = ZU.trimInternal(text(doc, 'article h1.publication-title'));
		if (title) item.title = title;
		let date = ZU.trimInternal(text(doc, 'dd.published'));
		date = ZU.strToISO(date) || date;
		if (date) item.date = date;
		item.place = 'Oslo';
		item.creators = [];
		for (let creator of doc.querySelectorAll('ul.authors li.author')) {
			item.creators.push(ZU.cleanAuthor(ZU.trimInternal(creator.textContent), 'author'));
		}
		item.tags = [];
		for (let tag of doc.querySelectorAll('ul.tags a')) {
			item.tags.push(ZU.trimInternal(tag.textContent));
		}
		item.attachments = item.attachments.filter(a => a.title != 'Snapshot');
		item.attachments = item.attachments.filter(a => a.mimeType != 'application/pdf');
		let pdfURL = doc.querySelector('a.download')?.href;
		if (pdfURL) {
			item.attachments.push({ url: pdfURL, title: 'Full Text PDF', mimeType: 'application/pdf' });
		}
		item.complete();
	});

	let em = await translator.getTranslatorObject();
	em.itemType = 'report';
	await em.doWeb(doc, url);
}
```

Forskjeller fra varianten uten EM:

| Del | Uten EM | Med EM |
|---|---|---|
| Felt fra siden | Tilordnes direkte | Tilordnes bare hvis verdien ikke er tom (`if (title) item.title = title;`), slik at EMs verdi beholdes ellers |
| Faste verdier | Tilordnes | Tilordnes (overstyrer alltid) |
| `url` | Legges til automatisk | Settes av EM |
| Personer | Legges til | `item.creators = [];` først, så dine personer erstatter EMs |
| Emneord | Legges til | `item.tags = [];` først |
| Øyeblikksbilde | Legges til hvis på | EM legger det til; fjernes med `filter` hvis av |
| PDF | Legges til hvis funnet | EMs PDF fjernes, og din legges til hvis funnet |

Linjene for personer, emneord og vedlegg tas bare med når de tilhørende innstillingene er brukt.

## 7. Den innbakte innstillingsblokken

Når *Bak inn innstillingene i filen* er på, legges innstillingene inn som en kommentar mellom koden og testcasene:

```
/** BEGIN TRANSLATOR GENERATOR SPEC **
{
	"generator": "zotero-translator-generator",
	"version": 1,
	"codeHash": "1b329a88",
	"spec": { … }
}
** END TRANSLATOR GENERATOR SPEC **/
```

| Nøkkel | Innhold |
|---|---|
| `generator` | Alltid `"zotero-translator-generator"`. |
| `version` | Formatversjon for blokken (nå `1`). |
| `codeHash` | Kontrollsum (FNV-1a, 32 bit) av koden etter lisensblokken, med linjeskift normalisert. Brukes til å oppdage om koden er endret for hånd etter at den ble generert. |
| `spec` | Alle innstillingene i panelet, se tabellen under. |

Innholdet i `spec`:

| Nøkkel | Innhold |
|---|---|
| `version` | Formatversjon for innstillingene (nå `1`). |
| `meta` | `translatorID`, `label`, `creator`, `target`, `priority`. |
| `itemType` | Elementtypen. |
| `useEM` | Om Embedded Metadata brukes. |
| `detection` | `urlPattern` og `selector`. |
| `fields` | Liste over felt: `id`, `field`, `source` (`kind` = `selector` med `selector` og `attribute`, `constant` med `value`, eller `url`) og `transforms` (liste med `kind` og eventuelle `pattern`, `replacement` eller `value`). |
| `creators` | Liste over personrader: `id`, `creatorType`, `selector`, `split`, `nameFormat` (`firstLast`, `lastFirst` eller `single`). |
| `tagSelector` | Selektoren for emneord. |
| `attachments` | `snapshot` (sann/usann) og `pdfSelector`. |
| `multiple` | `enabled` og `rowSelector`. |
| `testUrls` | Adresser brukt som eksempelsider. |

Blokken er en vanlig JavaScript-kommentar og påvirker ikke hvordan Zotero kjører translatoren. Tegnsekvensen `*/` i innstillingsverdier skrives som `*\/`, slik at kommentaren ikke avsluttes for tidlig. JSON leser dette tilbake som `*/`.

Når filen åpnes igjen, leses hodet på nytt og går foran `meta` i blokken. Endrer du navnet eller target i Scaffold, er det altså den nye verdien som gjelder.

Blokken bør ikke være med i filer som sendes inn til zotero/translators.

## 8. Testcasene

Testcasene skrives mellom de faste markørene som Zotero og Scaffold leser:

```js
/** BEGIN TEST CASES **/
var testCases = [
	{
		"type": "web",
		"url": "https://www.example.no/rapporter/veileder-om-autisme",
		"items": [
			{
				"itemType": "report",
				"title": "Veileder om autisme",
				"creators": [ … ],
				"date": "2024-03-12",
				…
				"attachments": [ … ],
				"tags": [ … ],
				"notes": [],
				"seeAlso": []
			}
		]
	},
	{
		"type": "web",
		"url": "https://www.example.no/rapporter",
		"items": "multiple"
	}
]
/** END TEST CASES **/
```

- **Enkeltsider** får forhåndsvisningen som forventet element. **Listesider** får `"items": "multiple"`.
- Feltene sorteres som zotero/translators' verktøy gjør det: først `itemType`, tittelfelt, `creators` og datofelt, deretter øvrige felt alfabetisk, til slutt `attachments`, `tags`, `notes` og `seeAlso`.
- Vedlegg skrives bare med `title` og `mimeType`, emneord som `{ "tag": "…" }`, og personer med `firstName`, `lastName` og `creatorType` (eller `fieldMode: 1`).
- `libraryCatalog` tas med (lik translatorens navn, unntatt for Nettside), fordi Zotero legger det til. `accessDate` tas ikke med.
- Tester fra en fil som er åpnet, skrives ut uendret med mindre de oppdateres i panelet.

## 9. Fullstendig eksempel

Innstillinger: elementtype Rapport; tittel, sammendrag (metatagg), dato (Dato → ISO), rapportnummer (Hent ut `IS-\d+`), ISBN (Rens ISBN), fast institusjon og sted; forfattere (Fornavn Etternavn) og redaktører (Etternavn, Fornavn, delt på `;`); emneord; øyeblikksbilde og PDF; URL-mønster og element; listesider.

```js
{
	"translatorID": "00000000-0000-4000-8000-000000000000",
	"label": "Eksempeldirektoratet",
	"creator": "Kari Nordmann",
	"target": "^https?://(www\\.)?example\\.no/",
	"minVersion": "5.0",
	"maxVersion": "",
	"priority": 100,
	"inRepository": true,
	"translatorType": 4,
	"browserSupport": "gcsibv",
	"lastUpdated": "2026-09-23 10:00:00"
}

/*
	***** BEGIN LICENSE BLOCK *****
	(se kapittel 3)
	***** END LICENSE BLOCK *****
*/

function detectWeb(doc, url) {
	if (/\/rapporter\/[^/]+/.test(url) && doc.querySelector('article.publication')) {
		return 'report';
	}
	else if (getSearchResults(doc, true)) {
		return 'multiple';
	}
	return false;
}

function getSearchResults(doc, checkOnly) {
	var items = {};
	var found = false;
	var rows = doc.querySelectorAll('ul.results h3 > a');
	for (let row of rows) {
		let href = row.href;
		let title = ZU.trimInternal(row.textContent);
		if (!href || !title) continue;
		if (checkOnly) return true;
		found = true;
		items[href] = title;
	}
	return found ? items : false;
}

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

async function scrape(doc, url = doc.location.href) {
	let item = new Zotero.Item('report');
	item.title = ZU.trimInternal(text(doc, 'article h1.publication-title'));
	item.abstractNote = attr(doc, 'meta[name="description"]', 'content');
	let date = ZU.trimInternal(text(doc, 'dd.published'));
	item.date = ZU.strToISO(date) || date;
	item.reportNumber = (ZU.trimInternal(text(doc, 'dd.report-number')).match(/IS-\d+/) || [])[0] || '';
	item.ISBN = ZU.cleanISBN(ZU.trimInternal(text(doc, 'dd.isbn'))) || '';
	item.institution = 'Eksempel\'s direktorat';
	item.place = 'Oslo';
	item.url = url;
	for (let creator of doc.querySelectorAll('ul.authors li.author')) {
		item.creators.push(ZU.cleanAuthor(ZU.trimInternal(creator.textContent), 'author'));
	}
	for (let creator of doc.querySelectorAll('p.editors span.names')) {
		for (let name of creator.textContent.split(/;/i)) {
			name = ZU.trimInternal(name);
			if (name) item.creators.push(ZU.cleanAuthor(name, 'editor', true));
		}
	}
	for (let tag of doc.querySelectorAll('ul.tags a')) {
		item.tags.push(ZU.trimInternal(tag.textContent));
	}
	item.attachments.push({ title: 'Snapshot', document: doc });
	let pdfURL = doc.querySelector('a.download')?.href;
	if (pdfURL) {
		item.attachments.push({ url: pdfURL, title: 'Full Text PDF', mimeType: 'application/pdf' });
	}
	item.complete();
}

/** BEGIN TEST CASES **/
var testCases = [ … ]
/** END TEST CASES **/
```
