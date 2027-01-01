# Referanse for generert kode

[English](../generated-code.md) · **Norsk**

Dette dokumentet beskriver translatorfilene utvidelsen lager: filens oppbygning, hvilken kode hver innstilling gir, den innbakte innstillingsblokken og formatet på testcasene. Koden følger malen `.bin/templates/web.js` og konvensjonene i [zotero/translators](https://github.com/zotero/translators). Genererte filer er kontrollert mot ESLint-oppsettet repoet bruker ved innsending. Utdragene under er laget av generatoren selv, for det meste fra [`examples/`](../../examples/).

## Innhold

1. [Filens oppbygning](#1-filens-oppbygning)
2. [Hodet](#2-hodet)
3. [Lisensblokken](#3-lisensblokken)
4. [Funksjonene](#4-funksjonene)
5. [Typeregler](#5-typeregler)
6. [Felt](#6-felt)
7. [Personer, emneord og notater](#7-personer-emneord-og-notater)
8. [Vedlegg](#8-vedlegg)
9. [Embedded Metadata-varianten](#9-embedded-metadata-varianten)
10. [Hjelpefunksjoner](#10-hjelpefunksjoner)
11. [Den innbakte innstillingsblokken](#11-den-innbakte-innstillingsblokken)
12. [Testcasene](#12-testcasene)

---

## 1. Filens oppbygning

En generert fil har disse delene, i denne rekkefølgen:

| Del | Innhold | Alltid med? |
|---|---|---|
| Hode | JSON-objekt med translatorens metadata | Ja |
| Lisensblokk | Kommentar med AGPL-lisensen og copyright-linje | Ja |
| Tabeller (`var DOMSTOLER = {…}`) | Tabellene til *Slå opp i tabell* | Bare når oppryddingen brukes |
| `ITEM_TYPES` og `getVariant` | Typereglene | Bare med typeregler |
| `detectWeb` | Avgjør om og hvordan siden kan lagres | Ja |
| `getSearchResults` | Finner treffene på listesider | Bare når *Liste-/søkesider* er på og *Treff-lenker* er fylt ut |
| `doWeb` | Inngangspunktet når brukeren lagrer | Ja |
| `scrape` | Lager elementet fra én side | Ja |
| `getValueByLabel`, `getTextWithout`, `fillTemplate`, `formatDate`, `getJSONLD` | Hjelpefunksjoner | Bare når kildene eller oppryddingene brukes |
| Innstillingsblokk | Innstillingene som kommentar | Bare når *Bak inn innstillingene i filen* er på |
| Testcaser | `var testCases = [...]` mellom faste markører | Ja (tom liste hvis ingen tester) |

Innrykk er tabulator, og strenger bruker enkle anførselstegn, som i zotero/translators.

## 2. Hodet

```json
{
	"translatorID": "b7e3c1a2-5d4f-4e6a-9c8b-1f2e3d4c5b6a",
	"label": "Regjeringen.no (eksempel)",
	"creator": "Sondre Bogen-Straume",
	"target": "^https?://www\\.regjeringen\\.no/",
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

I modusen *Rediger koden* hentes `translatorID`, `label`, `creator`, `target`, `priority` og `lastUpdated` fra panelet, mens resten av det opprinnelige hodet beholdes (se [Redigere eksisterende translatorer](redigere-eksisterende.md#5-to-måter-å-lagre-på)).

## 3. Lisensblokken

Standardblokken fra zotero/translators med GNU Affero General Public License, versjon 3 eller senere. Copyright-linjen lages av inneværende år og *Ditt navn*:

```
Copyright © 2026 Sondre Bogen-Straume
```

Lisensen gjelder translatoren som lages. Den er den samme som for selve utvidelsen (AGPL-3.0 eller senere), men copyright-linjen i translatoren gjelder den som har laget translatoren.

## 4. Funksjonene

### `detectWeb(doc, url)`

Formen avhenger av innstillingene under *Gjenkjenning* og av om typeregler er i bruk. Når både URL-mønster og element er satt, kombineres de med `&&`. Med én elementtype returneres typen direkte (`return 'report';`); med typeregler og standardtype returneres `ITEM_TYPES[getVariant(doc, url)]`; med typeregler uten standardtype kontrolleres regeltreffet først (se [kapittel 5](#5-typeregler)).

Parametre som ikke brukes, får `_` foran navnet, slik zotero/translators' lint krever: `_url` når bare et element kontrolleres, og `_doc, _url` når det ikke finnes betingelser eller typeregler. En ubrukt `doc` foran en brukt `url` er tillatt og beholder navnet.

**Ingen betingelser, ingen listesider** – alle sider innenfor target er enkeltsider:

```js
function detectWeb(_doc, _url) {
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

**Element som må finnes, med typeregler** (Regjeringen.no):

```js
function detectWeb(doc, url) {
	if (doc.querySelector('meta[name="DC.Title"]')) {
		return ITEM_TYPES[getVariant(doc, url)];
	}
	return false;
}
```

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
function detectWeb(doc, _url) {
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

Sider som hentes med `requestDocument`, er den statiske HTML-en fra serveren. Innhold som nettstedet legger til med JavaScript etter at siden er lastet, finnes ikke der. Se [Feilsøking](feilsoking.md#forhåndsvisningen-er-riktig-men-listesider-gir-tomme-elementer).

### `scrape(doc, url)`

**Uten Embedded Metadata** opprettes et nytt element, feltene fylles ut, og elementet lagres:

```js
async function scrape(doc, url = doc.location.href) {
	let item = new Zotero.Item('report');
	// felt, personer, emneord, vedlegg
	item.complete();
}
```

Med typeregler bestemmes elementtypen først:

```js
async function scrape(doc, url = doc.location.href) {
	let variant = getVariant(doc, url);
	let item = new Zotero.Item(ITEM_TYPES[variant] || 'webpage');
	…
}
```

`|| 'webpage'` er standardtypen og brukes også når en side fra en liste ikke passer med noen regel.

**Med Embedded Metadata**, se [kapittel 9](#9-embedded-metadata-varianten).

## 5. Typeregler

Med typeregler får filen en tabell over elementtyper og en funksjon som finner regelen for siden. Nøkkelen for hver regel er regelens navn i små bokstaver, med æ/ø/å gjort om og andre tegn byttet ut med `_` (f.eks. «Avgjørelse» → `avgjorelse`). Standardtypen har nøkkelen `default`.

```js
var ITEM_TYPES = {
	nou: 'book',
	proposisjon: 'book',
	melding: 'book',
	rundskriv: 'statute',
	dokument: 'document',
	default: 'webpage'
};

function getVariant(doc) {
	if (/^nou$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'nou';
	if (/^(budsjett)?proposisjon$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'proposisjon';
	…
	return 'default';
}
```

| Betingelse | Kode |
|---|---|
| URL passer med | `if (/\/Innstillinger\//.test(url)) return 'innstilling';` |
| Element finnes | `if (doc.querySelector('.case-header')) return 'avgjorelse';` |
| Verdi passer med | `if (/^nou$/i.test(<kilde>)) return 'nou';` (flagget `i`: ser bort fra store og små bokstaver) |

- `getVariant` får parameteren `url` bare når en regel bruker adressen, fordi zotero/translators' lint ikke tillater ubrukte parametere. Kallene er alltid `getVariant(doc, url)`.
- Skal sider uten regeltreff **ikke gjenkjennes**, mangler `default` i `ITEM_TYPES`, `getVariant` returnerer `''`, og `detectWeb` sjekker resultatet:

```js
	let variant = getVariant(doc, url);
	if (variant) {
		return ITEM_TYPES[variant];
	}
```

### «Gjelder for» i koden

Felt, personer og vedlegg som ikke gjelder alle typer, pakkes inn i en kontroll av `variant`. Påfølgende linjer med samme kontroll deler én blokk:

```js
	if (['nou', 'proposisjon', 'melding'].includes(variant)) {
		item.shortTitle = attr(doc, 'meta[property="og:title"]', 'content');
	}
	if (variant == 'nou') {
		item.series = 'Norges offentlige utredninger';
		item.seriesNumber = (attr(doc, 'meta[property="og:title"]', 'content').match(/^NOU\s+(\d{4}:\s*\d+)/) || [])[1] || '';
	}
```

**Feltnavn per type.** Et felt skrives med riktig navn for hver elementtype, og utelates for typer som ikke har det. En tittel som gjelder alle typene i Regjeringen.no-eksempelet, blir derfor to blokker, fordi statutter kaller feltet `nameOfAct`:

```js
	if (['nou', 'proposisjon', 'melding', 'dokument', 'default'].includes(variant)) {
		item.title = (attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content')).replace(/\s+-\s+/g, ' ');
	}
	if (variant == 'rundskriv') {
		item.nameOfAct = (attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content')).replace(/\s+-\s+/g, ' ');
	}
```

## 6. Felt

### Kilder

Tabellen viser koden uten Embedded Metadata (direkte tilordning).

| Kilde | Kode |
|---|---|
| Element på siden, **tekst** | `item.title = ZU.trimInternal(text(doc, 'h1'));` |
| Element på siden, tekst med **Ignorer elementer** | `item.abstractNote = getTextWithout(doc, '.snl-summary', 'h2, .snl-lastchanged');` |
| Element på siden, **alle treff** | `item.extra = Array.from(doc.querySelectorAll('p.morTag_mf'), el => ZU.trimInternal(el.textContent)).filter(Boolean).join('\n');` |
| Element på siden, `href` eller `src` | `item.url = (doc.querySelector('a.permalink')?.href \|\| '');` |
| Element på siden, annet attributt | `item.date = attr(doc, 'time', 'datetime');` |
| Metatagg | `item.title = attr(doc, 'meta[name="citation_title"]', 'content');` |
| Etikett i faktaboks | `item.codeNumber = getValueByLabel(doc, 'Dato');` |
| JSON-LD | `item.title = getJSONLD(doc, 'headline');` |
| Sett sammen (mal) | `item.nameOfAct = fillTemplate('{type} {dato} [nr. {nr}] {tittel}', { type: …, dato: …, nr: …, tittel: … });` |
| Fast verdi | `item.place = 'Oslo';` |
| Sidens URL | `item.url = url;` |
| Med reservekilder | `item.title = attr(doc, 'meta[name="DC.Title"]', 'content') \|\| attr(doc, 'meta[property="og:title"]', 'content');` |

- `text()` og `attr()` er Zoteros egne hjelpefunksjoner. De returnerer tom streng når selektoren ikke treffer, og bruker det første treffet når den treffer flere.
- `href` og `src` leses fra DOM-egenskapen og ikke fra attributtet, slik at relative lenker blir fullstendige adresser.
- `ZU.trimInternal()` fjerner overflødige mellomrom og linjeskift fra teksten.
- Med *alle treff* leses attributter med `el.getAttribute(…)` (eller `el.href`), og tomme verdier fjernes med `filter(Boolean)`.
- Uten Embedded Metadata legges `item.url = url;` til automatisk for typer som har feltet `url`, når det ikke er mappet.
- Felt som ikke finnes for elementtypen, utelates. Er et felt mappet flere ganger for samme type, brukes den første mappingen.
- Kilder som ikke leser noe ennå (element uten selektor, tom etikett, sti eller mal), gir `''`. Et felt der ingen av kildene leser noe, utelates helt.
- I en mal er hver del et uttrykk i objektet til `fillTemplate`. Nøkler er uten anførselstegn når de er gyldige navn, slik zotero/translators' lint krever (`quote-props`).

### Betingelser

Med **Bare når …** legges feltets linjer i en `if`. Mønsteret får flagget `i`, og *ikke passer med* gir `!`:

```js
if (/ - /i.test(attr(doc, 'meta[name="DC.Title"]', 'content'))) {
	item.shortTitle = attr(doc, 'meta[property="og:title"]', 'content');
}
if (!/retracted/i.test(ZU.trimInternal(text(doc, 'p.status')))) {
	…
}
```

Med typeregler står `if`-en inni blokken for typene feltet gjelder for.

### Oppryddinger

Oppryddinger legges rundt uttrykket i rekkefølge. `X` står for uttrykket foran (kilden, eventuelt med reservekilder).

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
| Slå opp i tabell, *behold verdien* | `DOMSTOLER[court] \|\| court` (verdien legges først i en variabel, se under) |
| Slå opp i tabell, *tom* | `DOMSTOLER[X] \|\| ''` |
| Skriv ut dato | `formatDate(X, 'nb')` eller `formatDate(X, 'en')` |

- Er `X` ikke et enkelt funksjonskall eller en variabel, settes det i parentes, slik at rekkefølgen for operatorene blir riktig (f.eks. `(a || b).replace(…)`).
- *Dato → ISO* og *Slå opp i tabell* med *behold verdien* bruker verdien to ganger (den opprinnelige teksten beholdes når Zotero ikke forstår datoen, eller verdien ikke står i tabellen). Verdien legges derfor først i en variabel med samme navn som feltet:

```js
let date = ZU.trimInternal(text(doc, 'dd.published'));
item.date = ZU.strToISO(date) || date;

let court = (url.match(/\/avgjorelse\/([a-z]+)-/) || [])[1] || '';
item.court = DOMSTOLER[court] || court;
```

  Inni en mal gjentas uttrykket i stedet, fordi hver del er ett uttrykk: `DOKUMENTTYPER[(url.match(…) || [])[1] || ''] || ((url.match(…) || [])[1] || '')`.

- Strenger escapes (`'`, `\`, linjeskift), og regex-mønstre skrives som literaler der skråstreker escapes. Et ugyldig mønster skrives i stedet som `new RegExp('…')`, slik at resten av filen fortsatt er gyldig JavaScript. Feilen oppstår da først når Zotero kjører linjen, og panelet varsler om det (se [Brukerveiledning](brukerveiledning.md#511-kode)).

## 7. Personer, emneord og notater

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

Med **Les** satt til et attributt (her `content` fra en metatagg):

```js
for (let creator of doc.querySelectorAll('meta[name="DC.Creator"]')) {
	let name = ZU.trimInternal(creator.getAttribute('content') || '');
	if (name) item.creators.push({ lastName: name, creatorType: 'author', fieldMode: 1 });
}
```

Med **Del på (regex)** (her `,|\bog\b`) legges en indre løkke til. Mønsteret får flagget `i`, og tomme deler hoppes over:

```js
for (let creator of doc.querySelectorAll('.editors')) {
	for (let name of creator.textContent.split(/,|\bog\b/i)) {
		name = ZU.trimInternal(name);
		if (name) item.creators.push(ZU.cleanAuthor(name, 'editor'));
	}
}
```

**Opprydding av hvert navn** legges rundt navnet etter delingen (eller rundt teksten fra elementet uten deling):

```js
for (let creator of doc.querySelectorAll('#metaField_rettsmedlemmer')) {
	for (let name of creator.textContent.split(/,\s*|\s+og\s+/i)) {
		name = (ZU.trimInternal(name).replace(/^(Dommerne|Dommer)\s+/g, '')).replace(/\.$/g, '');
		if (name) item.creators.push(ZU.cleanAuthor(name, 'author'));
	}
}
```

Med **Hentes fra: Én verdi** leses navnet fra kilden, med oppryddingene rundt. Variabelen får navn etter rollen (`authorName`, `editorName` …), med tall bak når samme rolle brukes flere ganger:

```js
let authorName = getValueByLabel(doc, 'Departement');
if (authorName) item.creators.push({ lastName: authorName, creatorType: 'author', fieldMode: 1 });
```

Med *Del på* blir det en løkke over delene av verdien:

```js
for (let name of getJSONLD(doc, 'author.name').split(/;/i)) {
	name = ZU.trimInternal(name);
	if (name) item.creators.push(ZU.cleanAuthor(name, 'author'));
}
```

### Emneord

```js
// Tekst fra hvert element
for (let tag of doc.querySelectorAll('ul.tags a')) {
	item.tags.push(ZU.trimInternal(tag.textContent));
}

// Attributt, delt på komma
for (let tag of doc.querySelectorAll('meta[name="DC.Subject"]')) {
	for (let name of (tag.getAttribute('content') || '').split(/,/)) {
		name = ZU.trimInternal(name);
		if (name) item.tags.push(name);
	}
}

// Én verdi, delt på punktum
for (let name of getTextWithout(doc, '#metaField_stikkord', 'a').split(/\.\s*/)) {
	name = ZU.trimInternal(name);
	if (name) item.tags.push(name);
}
```

Oppryddinger av hvert emneord legges rundt `ZU.trimInternal(name)` som for personer.

### Notater

Hvert notat leses som et felt (kilde, reservekilder, oppryddinger) inn i en variabel (`note`, `note2` …). Teksten escapes med Zoteros `ZU.htmlSpecialChars`, og linjeskift blir `<br>`. Overskriften escapes når koden lages:

```js
let note = ZU.trimInternal(text(doc, '#metaField_henvisning')).replace(/\s*\|\s*/g, '\n');
if (note) item.notes.push({ note: '<h2>Henvisninger i teksten</h2><p>' + ZU.htmlSpecialChars(note).replace(/\n/g, '<br>') + '</p>' });
```

## 8. Vedlegg

Øyeblikksbildet bruker den allerede lastede siden, slik zotero/translators anbefaler:

```js
item.attachments.push({ title: 'Snapshot', document: doc });
```

Filer og lenker gir én løkke per rad. Et felles sett (`seen`) sørger for at samme adresse bare legges ved én gang:

```js
let seen = new Set();
for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
	let fileURL = link.href;
	if (!fileURL || seen.has(fileURL) || !/\.pdf$/i.test(fileURL)) continue;
	seen.add(fileURL);
	item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'Fulltekst PDF', mimeType: 'application/pdf' });
	break;
}
if (variant == 'nou') {
	for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
		…
		item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'Vedlegg PDF', mimeType: 'application/pdf' });
	}
}
```

| Innstilling | Kode |
|---|---|
| *Bare første treff* | `break;` etter første vedlegg |
| *Alle treff* | ingen `break` |
| *Adresse fra* `href`/`src` | `let fileURL = link.href;` / `link.src` |
| *Adresse fra* annet attributt | `let fileURL = link.getAttribute('content');` og `if (fileURL) fileURL = new URL(fileURL, url).href;` |
| *Bare adresser som passer med* | `!/…/i.test(fileURL)` i `continue`-betingelsen |
| *Tittel fra lenketeksten* | `title: ZU.trimInternal(link.textContent) \|\| 'Reserve'` |
| *Fast tittel* | `title: 'Fulltekst (PDF)'` |
| *Bare lenke* | `{ url: fileURL, title: …, mimeType: 'text/html', snapshot: false }` |
| *Annen fil* | ingen `mimeType` |

| Type | `mimeType` | Standardtittel |
|---|---|---|
| PDF | `application/pdf` | Full Text PDF |
| Word | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | Word Document |
| Excel | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` | Spreadsheet |
| PowerPoint | `application/vnd.openxmlformats-officedocument.presentationml.presentation` | Presentation |
| EPUB | `application/epub+zip` | EPUB |
| HTML | `text/html` | Full Text HTML |
| Annen fil | (ingen) | Attachment |
| Bare lenke | `text/html` med `snapshot: false` | Link |

## 9. Embedded Metadata-varianten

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
		item.attachments = item.attachments.filter(a => a.mimeType != 'application/pdf');
		let seen = new Set();
		for (let link of doc.querySelectorAll('a.download')) {
			…
		}
		item.complete();
	});

	let em = await translator.getTranslatorObject();
	em.itemType = 'report';
	await em.doWeb(doc, url);
}
```

Med typeregler står `let variant = getVariant(doc, url);` først i `scrape`, `em.itemType = ITEM_TYPES[variant] || 'webpage';`, og håndtereren bruker `variant` på samme måte som uten EM.

| Del | Uten EM | Med EM |
|---|---|---|
| Felt fra siden | Tilordnes direkte | Tilordnes bare hvis verdien ikke er tom (`if (title) item.title = title;`), slik at EMs verdi beholdes ellers |
| Faste verdier | Tilordnes | Tilordnes (overstyrer alltid) |
| `url` | Legges til automatisk | Settes av EM |
| Personer | Legges til | `item.creators = [];` først (for typene personradene gjelder), så dine personer erstatter EMs |
| Emneord | Legges til | `item.tags = [];` først |
| Øyeblikksbilde | Legges til hvis på | EM legger det til; fjernes med `filter` hvis av |
| PDF | Legges til fra vedleggsradene | EMs PDF fjernes når en PDF-rad gjelder, og radene legges til |

## 10. Hjelpefunksjoner

Tas bare med når de brukes, og står etter `scrape`.

**Etikett i faktaboks:**

```js
function getValueByLabel(doc, label) {
	label = label.toLowerCase();
	for (let el of doc.querySelectorAll('dt, th, td, strong, b, label, span, div')) {
		if (ZU.trimInternal(el.textContent).replace(/:$/, '').toLowerCase() != label) continue;
		if (el.nextElementSibling) return ZU.trimInternal(el.nextElementSibling.textContent);
		let rest = ZU.trimInternal(el.parentNode.textContent.replace(el.textContent, ''));
		if (rest) return rest.replace(/^:\s*/, '');
	}
	return '';
}
```

**Tekst uten bestemte underelementer:**

```js
function getTextWithout(doc, selector, exclude) {
	let el = doc.querySelector(selector);
	if (!el) return '';
	el = el.cloneNode(true);
	for (let child of el.querySelectorAll(exclude)) child.remove();
	return ZU.trimInternal(el.textContent);
}
```

Elementet klones, slik at selve dokumentet ikke endres.

**Sett sammen (mal):**

```js
function fillTemplate(template, values) {
	let fill = text => text.replace(/\{(\w+)\}/g, (_, name) => values[name] || '');
	// Optional parts in [ ] are left out when one of their values is empty
	let kept = template.replace(/\[([^\]]*)\]/g, (_, inner) => ((inner.match(/\{\w+\}/g) || []).every(part => values[part.slice(1, -1)]) ? inner : ''));
	return ZU.trimInternal(fill(kept));
}
```

**Skriv ut dato:** bruker Zoteros `ZU.strToISO` og skriver datoen med månedsnavn. En dato med bare år og måned gir «mai 2005», bare år gir «2005»:

```js
function formatDate(date, locale) {
	let iso = ZU.strToISO(date);
	if (!iso) return date;
	let [year, month, day] = iso.split('-').map(Number);
	let months = locale == 'en'
		? ['January', …, 'December']
		: ['januar', …, 'desember'];
	if (!month) return String(year);
	if (!day) return months[month - 1] + ' ' + year;
	return locale == 'en' ? months[month - 1] + ' ' + day + ', ' + year : day + '. ' + months[month - 1] + ' ' + year;
}
```

**JSON-LD:** går gjennom alle JSON-LD-blokker, følger stien gjennom `@graph` og lister, og returnerer verdiene i den første blokken som har noen, skilt med `; `:

```js
function getJSONLD(doc, path) {
	for (let script of doc.querySelectorAll('script[type="application/ld+json"]')) {
		let data;
		try {
			data = JSON.parse(script.textContent);
		}
		catch (e) {
			continue;
		}
		let nodes = [].concat(data['@graph'] || data);
		for (let key of path.split('.')) {
			nodes = nodes.flatMap(node => (node && typeof node == 'object' ? [].concat(node[key] ?? []) : []));
		}
		let values = nodes.filter(v => typeof v == 'string' || typeof v == 'number').map(v => ZU.trimInternal(String(v))).filter(Boolean);
		if (values.length) return values.join('; ');
	}
	return '';
}
```

**Tabeller** står øverst i filen, én per navn. Navnet skrives med store bokstaver og `_` (tillatt av `camelcase`-regelen for konstanter). Nøkler har anførselstegn bare når de trenger det. Står en verdi flere ganger, tas bare den første med:

```js
var DOMSTOLER = {
	hr: 'Norges Høyesterett',
	lb: 'Borgarting lagmannsrett',
	'x-y': 'Eksempel med bindestrek'
};
```

To tabeller med samme navn og ulikt innhold får `_2`, `_3` osv.; like tabeller deles.

## 11. Den innbakte innstillingsblokken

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

Innholdet i `spec` (formatversjon 3, fra utvidelsens versjon 0.5.0):

| Nøkkel | Innhold |
|---|---|
| `version` | Formatversjon for innstillingene (`3`). Filer med versjon `1` (utvidelsens 0.1–0.2) og `2` (0.3–0.4) migreres automatisk ved åpning. |
| `meta` | `translatorID`, `label`, `creator`, `target`, `priority`. |
| `itemType` | Elementtypen, eller standardtypen med typeregler. |
| `typeRules` | Liste over regler: `id`, `name`, `itemType`, `condition` (`kind` = `url` med `pattern`, `exists` med `selector`, eller `value` med `source` og `pattern`). |
| `ruleFallback` | `default` (sider uten treff får `itemType`) eller `none` (gjenkjennes ikke). |
| `useEM` | Om Embedded Metadata brukes. |
| `detection` | `urlPattern` og `selector`. |
| `fields` | Liste over felt: `id`, `field`, `source`, `fallbacks` (liste med kilder), `transforms`, `rules` (regel-ID-er; tom = alle) og eventuelt `condition` (`source`, `pattern`, `negate`). En kilde har `kind` = `selector` (med `selector`, `attribute` og eventuelt `all`, `join`, `exclude`), `label` (med `label`), `constant` (med `value`), `url`, `template` (med `template` og `parts`) eller `jsonld` (med `path`). Oppryddinger har `kind` og innstillingene sine, f.eks. `pattern`, `replacement`, `value`, `entries` eller `locale`. |
| `creators` | Liste over personrader: `id`, `creatorType`, `from` (`elements` eller `value`), `selector`, `attribute`, `value` (kilden når `from` er `value`), `split`, `transforms`, `nameFormat` (`firstLast`, `lastFirst` eller `single`), `rules`. |
| `tags` | `from`, `selector`, `attribute`, `value`, `split`, `transforms`. |
| `notes` | Liste over notater: `id`, `title`, `source`, `fallbacks`, `transforms`, `rules`. |
| `attachments` | `snapshot` (sann/usann) og `files`: liste med `id`, `selector`, `attribute`, `all`, `urlFilter`, `kind` (`pdf`, `word`, `excel`, `powerpoint`, `epub`, `html`, `other`, `link`), `titleFrom` (`text` eller `fixed`), `title`, `rules`. |
| `multiple` | `enabled` og `rowSelector`. |
| `testUrls` | Adresser brukt som eksempelsider. |

Blokken er en vanlig JavaScript-kommentar og påvirker ikke hvordan Zotero kjører translatoren. Tegnsekvensen `*/` i innstillingsverdier skrives som `*\/`, slik at kommentaren ikke avsluttes for tidlig. JSON leser dette tilbake som `*/`.

Når filen åpnes igjen, leses hodet på nytt og går foran `meta` i blokken. Endrer du navnet eller target i Scaffold, er det altså den nye verdien som gjelder.

Blokken bør ikke være med i filer som sendes inn til zotero/translators.

## 12. Testcasene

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

- **Enkeltsider** får resultatet fra forhåndsvisningen som forventet element. I Edge og Chrome er det resultatet fra Zoteros motor, renset med Zoteros egen `sanitizeItem` fra testkjøreren (samme som Scaffold lagrer). **Listesider** får `"items": "multiple"`.
- Tester med **Vent på skript** får `"defer": true`.
- Feltene sorteres som zotero/translators' verktøy gjør det: først `itemType`, tittelfelt, `creators` og datofelt, deretter øvrige felt alfabetisk, til slutt `attachments`, `tags`, `notes` og `seeAlso`.
- Vedlegg skrives med `title`, `mimeType` og eventuelt `snapshot: false`; emneord som `{ "tag": "…" }`; personer med `firstName`, `lastName` og `creatorType` (eller `fieldMode: 1`).
- `libraryCatalog` tas med (lik translatorens navn, unntatt for Nettside), fordi Zotero legger det til. Det samme gjelder `shortTitle` når Zotero lager den fra tittelen. `accessDate` tas ikke med.
- Tester fra en fil som er åpnet, skrives ut uendret med mindre de oppdateres i panelet.
