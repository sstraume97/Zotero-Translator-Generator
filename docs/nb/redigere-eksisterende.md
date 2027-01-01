# Redigere eksisterende translatorer

[English](../editing-existing.md) · **Norsk**

Utvidelsen kan åpne translatorer som allerede finnes, enten de er laget med utvidelsen eller skrevet for hånd. Det gjør det mulig å fortsette arbeidet senere, rette opp en translator når nettstedet endrer seg, eller bruke en eksisterende translator som utgangspunkt for en ny.

## Innhold

1. [Åpne en translator](#1-åpne-en-translator)
2. [To typer filer](#2-to-typer-filer)
3. [Hva som skjer når en fil åpnes](#3-hva-som-skjer-når-en-fil-åpnes)
4. [Importmeldingen og advarslene](#4-importmeldingen-og-advarslene)
5. [To måter å lagre på](#5-to-måter-å-lagre-på)
6. [Hva som gjenkjennes i håndskrevet kode](#6-hva-som-gjenkjennes-i-håndskrevet-kode)
7. [Claude Code](#7-claude-code)
8. [Typiske arbeidsflyter](#8-typiske-arbeidsflyter)
9. [Viktig om translator-ID og automatiske oppdateringer](#9-viktig-om-translator-id-og-automatiske-oppdateringer)

---

## 1. Åpne en translator

Klikk **Åpne…** i topplinjen. Dialogen har tre kilder.

### Fra fil

**Velg .js-fil…** åpner en translatorfil fra maskinen, f.eks. en fil du har lastet ned fra utvidelsen tidligere, eller en fil fra mappen `translators` i Zoteros datamappe.

### Fra Zotero på denne maskinen

Utvidelsen spør Zotero desktop direkte, på samme måte som Zotero Connector gjør. Dette krever at Zotero kjører.

- **Translatorer for denne siden** viser translatorene Zotero vurderer for siden du står på, dvs. de som har en *target* som passer med adressen. Listen inneholder ofte også generelle translatorer som Embedded Metadata, COinS, unAPI og DOI, som passer med alle sider.
- **Søk i alle installerte** søker i navnene til alle web-translatorer som er installert i Zotero (inntil 30 treff vises). Listen hentes første gang søkefeltet får fokus.

Klikk på et navn for å åpne translatoren. Vises meldingen *Zotero kjører ikke (eller connector-serveren er av)*, svarer ikke Zoteros lokale tjeneste for nettleserutvidelser. Som regel betyr det at Zotero ikke er startet. Zotero Connector i nettleseren bruker den samme tjenesten og vil da heller ikke få kontakt.

Teknisk: utvidelsen bruker Zoteros lokale connector-server på `http://127.0.0.1:23119` med endepunktene `/connector/ping`, `/connector/getTranslators` og `/connector/getTranslatorCode`. Se [Utviklerveiledning](utvikling.md#8-zotero-og-github).

### Fra zotero/translators på GitHub

Søker i filnavnene i det offentlige [zotero/translators](https://github.com/zotero/translators)-repoet (inntil 30 treff vises) og åpner den nyeste versjonen fra hovedgrenen (`master`). Fillisten hentes første gang søkefeltet får fokus. GitHub begrenser antall uautentiserte forespørsler (60 i timen per IP-adresse); når grensen er nådd, vises en feilmelding.

## 2. To typer filer

| Filtype | Kjennetegn | Resultat ved åpning |
|---|---|---|
| **Laget med utvidelsen, med innbakte innstillinger** | Filen inneholder blokken `/** BEGIN TRANSLATOR GENERATOR SPEC **` (se [Referanse for generert kode](generert-kode.md#11-den-innbakte-innstillingsblokken)). | Innstillingene gjenopprettes nøyaktig. |
| **Alle andre** (håndskrevne, fra zotero/translators, eller laget med utvidelsen uten innbakte innstillinger) | Ingen innstillingsblokk. | Koden analyseres, og kjente mønstre gjøres om til innstillinger. |

Filer som er laget med utvidelsen uten innbakte innstillinger, gjenkjennes som regel fullstendig, fordi utvidelsen kjenner igjen sin egen kode. Da er det bare de tilfeldige ID-ene på radene som skiller seg fra originalen, og koden som genereres på nytt, blir identisk.

## 3. Hva som skjer når en fil åpnes

1. **Hodet leses.** Translator-ID, navn, creator, target og prioritet overføres til seksjonen *Translator*.
2. **Testcasene leses** og vises under *Testcaser*.
3. **Innstillingene gjenopprettes:**
   - Har filen innbakte innstillinger, brukes de direkte. Utvidelsen sammenligner deretter koden i filen med en kontrollsum som ble lagret da koden ble generert. Er koden endret etterpå (f.eks. i Scaffold eller en teksteditor), vises advarselen *Koden er redigert for hånd etter at den ble generert*.
   - Ellers analyseres koden (se [kapittel 6](#6-hva-som-gjenkjennes-i-håndskrevet-kode)).
4. **Lagringsmodus velges automatisk:** *Generer koden fra innstillingene* for filer med uendrede innbakte innstillinger, og når innstillingene gir tilbake nøyaktig den samme koden. Ellers *Rediger koden*.
5. **Innbakte innstillinger** er slått på hvis filen hadde dem fra før, og ellers av.
6. **Prosjektet lagres** med translatorens ID. Finnes det allerede et lagret prosjekt med samme ID, spør utvidelsen først om det skal erstattes.
7. **Koden slik den ble åpnet** lagres i prosjektet, så du kan gå tilbake til den.

## 4. Importmeldingen og advarslene

<img src="screenshot-import.png" alt="Importmeldingen for en håndskrevet translator" width="420">

Etter åpning vises en melding øverst i panelet med kilden (f.eks. «Zotero: Wikipedia» eller filnavnet) og én av disse to setningene:

- *Åpnet med lagrede innstillinger* (innbakte innstillinger ble funnet).
- *Innstillingene ble gjenkjent fra koden* (koden ble analysert).

Meldingen er grønn når translatoren ble gjenkjent fullstendig, og oransje når filen har egendefinert kode. Det er ikke en feil: Filen virker som før, og panelet endrer bare delene det forstår. **Egendefinert kode i denne filen** viser hva det gjelder:

| Advarsel | Betydning |
|---|---|
| *Filen har ikke et gyldig translator-hode.* | Filen starter ikke med et JSON-objekt som kan leses. |
| *Dette er ikke en web-translator …* | `translatorType` mangler bit 4 (web). Import-, eksport- og søketranslatorer kan åpnes, men utvidelsen kan bare lage web-translatorer. |
| *Koden er redigert for hånd etter at den ble generert.* | Kontrollsummen stemmer ikke med koden. |
| *Hjelpefunksjoner: navn, navn* | Filen har funksjoner utover `detectWeb`, `doWeb`, `getSearchResults` og `scrape`. |
| *Kode utenfor funksjoner (konstanter o.l.).* | Filen har variabler eller annen kode på øverste nivå. |
| *Gjør HTTP-forespørsler (API, eksportformater).* | Koden bruker `request`, `requestText`, `requestJSON`, `requestDocument` (utover standardmønsteret for listesider), `ZU.doGet`, `ZU.doPost` eller `processDocuments`. |
| *Bruker XPath.* | Koden bruker XPath som ikke har en nøyaktig CSS-ekvivalent. |
| *Kaller import-/søketranslatorer (RIS, BibTeX, DOI …).* | Koden laster en import- eller søketranslator. |
| *Velger mellom flere elementtyper.* | Koden kan lage elementer av ulike typer. Utvidelsen velger den første den finner. |
| *Typeregler som ikke ble forstått.* | `getVariant`/`ITEM_TYPES` finnes, men har en form som ikke kan leses. |
| *Gjenkjenningslogikk som ikke ble forstått.* | En betingelse i `detectWeb` passer ikke med noe kjent mønster. |
| *Trefflistelogikk som ikke ble forstått.* | `getSearchResults` finnes, men uten en `querySelectorAll` med fast selektor. |
| *Feltverdier som ikke ble forstått: felt, felt* | Feltene tilordnes med uttrykk som ikke kan representeres, f.eks. funksjonskall til hjelpefunksjoner, beregninger eller `text()` med indeks. |
| *Ukjente felt: felt* | Koden setter felt som ikke finnes for elementtypen (heller ikke som basisfelt). |
| *Personlogikk som ikke ble forstått.* | Personer legges til på en måte som ikke passer med de kjente løkkemønstrene. |
| *Emneordlogikk som ikke ble forstått.* | Emneord legges til utenfor en `querySelectorAll`-løkke. |
| *Vedleggslogikk som ikke ble forstått.* | Vedlegg som ikke er øyeblikksbilde eller PDF fra en fast selektor. |
| *Legger til notater på en annen måte enn utvidelsen gjør.* | Koden legger til notater i en form utvidelsen ikke kjenner igjen (se [Notater](#notater)). |
| *Innstillinger som bare gjelder under vilkår i koden …* | Feltet står inni en `if`-gren. Vilkåret vises ved feltet. |
| *Kode som endrer det ferdige elementet på andre måter.* | Elementet endres med annet enn tilordninger og `push`, f.eks. `delete item.abstractNote` eller en egen funksjon som får elementet. |
| *Syntaksfeil: …* | Koden kan ikke tolkes som JavaScript. Ingen innstillinger kan gjenkjennes. |

Meldingen kan lukkes med ×. Den vises ikke igjen for prosjektet, men den egendefinerte koden er fortsatt markert i seksjonene og i editoren.

De fleste translatorene i zotero/translators har noe egendefinert kode. Av de 708 som kan brukes på nettsider, har 631 minst én del som kan endres fra panelet, mens 12 gjenkjennes fullstendig. Se [Analyse av zotero/translators](analyse-zotero-translators.md).

## 5. To måter å lagre på

Øverst i seksjonen *Kode* velger du hva som styrer filen.

### Generer koden fra innstillingene over

Hele koden lages på nytt fra innstillingene i panelet, akkurat som for et nytt prosjekt. Bruk dette når translatoren er laget med utvidelsen, eller når du bevisst vil bygge den opp på nytt. Har filen egendefinert kode, blir den ikke med, og utvidelsen spør først.

### Rediger koden

Koden er originalen, og innstillingene viser delene av den som panelet forstår. Dette velges automatisk for håndskrevne translatorer. Du kan arbeide på to måter, også om hverandre:

- **I panelet.** Endrer du et felt, en person, et vedlegg eller lignende, skrives bare akkurat den verdien om i koden. Nye felt settes inn rett før `item.complete()`. Kommentarer, formatering og all annen kode blir stående tegn for tegn.
- **I kodeeditoren.** Klikk **Vis kode**. Editoren har fargelegging, søk (Ctrl+F), angring (Ctrl+Z) og markering av syntaksfeil. **Større** lar den fylle hele panelet. Innstillingene over leses på nytt mens du skriver.

Slik henger panelet og koden sammen:

| I panelet | Betydning |
|---|---|
| **Linje 150** under et felt | Klikk for å se feltet i koden. |
| `if (isStatute)` ved siden av linjenummeret | Feltet settes bare når dette vilkåret i koden er oppfylt. Samme felt kan derfor stå flere ganger. Vilkåret endres i koden. |
| **Egendefinert kode** med oransje kant | Steder i koden ingen innstilling viser. Linjenummeret viser stedet, og **Forklar** spør Claude Code hva det gjør. I editoren er de samme linjene markert. |
| *Koden velger mellom: …* | Koden bestemmer elementtypen selv, og typene er de den kan velge. |
| 🔒 *Kan bare endres i koden* | Koden gjør dette på en måte panelet ikke kan skrive om. |

Kan en endring ikke gjøres trygt, blir den ikke gjort, og en melding sier hvorfor: Delen styres av egendefinert kode, det finnes ikke noe sikkert sted å sette inn noe nytt, eller et navn er opptatt. Endre det da i koden.

Har koden en syntaksfeil, viser innstillingene den siste versjonen som virket, og de kan ikke endres før feilen er rettet.

**Tilbake til koden slik den ble åpnet** fjerner alle endringene i koden siden filen ble åpnet.

**Hode og tester** styres alltid av panelet: translator-ID, navn, creator, target, prioritet og `lastUpdated`. Andre felt i det opprinnelige hodet (`minVersion`, `configOptions` osv.) beholdes. En innbakt innstillingsblokk fjernes, siden den ikke lenger ville beskrevet koden.

I Edge og Chrome kjører forhåndsvisningen og testene koden slik den står, med Zoteros motor. I Firefox bygger forhåndsvisningen på innstillingene og viser ikke det egendefinert kode gjør (se [Brukerveiledning, 5.9](brukerveiledning.md#59-forhåndsvisning)).

Du kan også redigere koden til et prosjekt du har laget i panelet: **Vis kode → Rediger koden**.

## 6. Hva som gjenkjennes i håndskrevet kode

Koden analyseres som et syntakstre (med [acorn](https://github.com/acornjs/acorn)), ikke med tekstsøk. Formatering, kommentarer og variabelnavn spiller derfor ingen rolle. Mønstrene under er de samme som utvidelsen selv genererer, pluss vanlige varianter i håndskrevne translatorer. Variabler slås opp der de er deklarert, så to løkker eller blokker som bruker samme variabelnavn, blandes ikke sammen.

### Elementtype og grunnlag

| Mønster | Gir |
|---|---|
| `new Zotero.Item('report')` | Elementtype |
| `em.itemType = 'report'` (eller annen variabel) | Elementtype |
| `return 'report'` i `detectWeb` | Elementtype (hvis ingen av de to over finnes) |
| Embedded Metadata-ID `951c027d-74ac-47d4-a107-9c3069ab7b48` i koden | *Start med Embedded Metadata* på |

Finnes ingen elementtype, brukes Nettside (`webpage`).

### Typeregler

Typeregler gjenkjennes når koden har utvidelsens form: en tabell `var ITEM_TYPES = { nøkkel: 'type', … }` og en funksjon `getVariant(doc[, url])` med én `if (…) return 'nøkkel';` per regel.

| Mønster i `getVariant` | Gir |
|---|---|
| `if (/mønster/.test(url)) return 'nøkkel';` | Regel med betingelsen *URL passer med* |
| `if (doc.querySelector('sel')) return 'nøkkel';` | Regel med betingelsen *Element finnes* |
| `if (/mønster/i.test(<verdi>)) return 'nøkkel';` | Regel med betingelsen *Verdi passer med*; verdien gjenkjennes som en feltkilde |
| `return 'default';` til slutt | Sider uten treff får standardtypen (`ITEM_TYPES.default`) |
| `return '';` til slutt | Sider uten treff gjenkjennes ikke; standardtypen hentes fra `ITEM_TYPES[variant] \|\| 'type'` |

Regelens navn blir nøkkelen (f.eks. `nou`). Blokker av typen `if (variant == 'nou') { … }` og `if (['a', 'b'].includes(variant)) { … }` gir **Gjelder for** på felt, personer og vedlegg inni dem.

Håndskrevne translatorer som velger type på andre måter (f.eks. en egen `classifyDocument()`), gir advarselen *Hjelpefunksjoner* og eventuelt *Velger mellom flere elementtyper*.

### Gjenkjenning (`detectWeb`)

Den første `if`-setningen som returnerer en elementtype (ikke `'multiple'`), eller som returnerer `ITEM_TYPES[…]`, analyseres. Betingelser kombinert med `&&` leses hver for seg:

| Betingelse | Gir |
|---|---|
| `/mønster/.test(url)` | URL-mønster |
| `url.includes('tekst')` | URL-mønster (teksten escapet) |
| `url.indexOf('tekst') != -1`, `> -1` eller `>= 0` | URL-mønster |
| `url.match(/mønster/)`, `url.search(/mønster/)` | URL-mønster |
| `doc.querySelector('selektor')` | Element som må finnes |
| `text(doc, 'selektor')` | Element som må finnes |

### Listesider (`getSearchResults`)

Den første `querySelectorAll('selektor')` med fast selektor i `getSearchResults` blir **Treff-lenker**, og *Liste-/søkesider* slås på.

### Felt

Alle tilordninger av typen `item.felt = …` gjenkjennes, uansett hva variabelen for elementet heter (`item`, `newItem` eller andre parameteren i en `itemDone`-håndterer). Verdien kan være:

| Uttrykk | Gir |
|---|---|
| `'tekst'`, `` `tekst` `` (uten innskutte uttrykk) | Fast verdi |
| `url` | Sidens URL |
| `text(doc, 'sel')`, `innerText(doc, 'sel')` | Element på siden, tekst |
| `attr(doc, 'sel', 'attributt')` | Element på siden, attributt |
| `doc.querySelector('sel')?.href` / `.src` | Element på siden, `href`/`src` |
| `doc.querySelector('sel')?.textContent` / `.innerText` | Element på siden, tekst |
| `Array.from(doc.querySelectorAll('sel'), el => …).filter(Boolean).join('skilletegn')` | Element på siden, *alle treff* |
| `getTextWithout(doc, 'sel', 'ignorer')` | Element på siden, tekst med *Ignorer elementer* |
| `getValueByLabel(doc, 'Etikett')` | Etikett i faktaboks |
| `getJSONLD(doc, 'author.name')` | JSON-LD |
| `fillTemplate('mal', { navn: <uttrykk>, … })` | Sett sammen (mal); hver egenskap blir en del, og uttrykkene gjenkjennes som felt |
| `TABELL[x] \|\| x`, `TABELL[x] \|\| ''` (med `var TABELL = { … }` øverst i filen, bare strengverdier) | Slå opp i tabell (behold verdien / tom) |
| `formatDate(x, 'nb')`, `formatDate(x, 'en')` | Skriv ut dato |
| `a \|\| b \|\| c` (der hver del er en kilde uten opprydding) | Kilde med reservekilder |
| `ZU.trimInternal(x)`, `ZU.trim(x)`, `x.trim()` | (ingen opprydding; teksten trimmes alltid) |
| `ZU.strToISO(x)`, også `ZU.strToISO(x) \|\| x` | Dato → ISO |
| `ZU.cleanDOI(x)`, `ZU.cleanISBN(x)`, `ZU.cleanISSN(x)` | Rens DOI/ISBN/ISSN |
| `ZU.capitalizeTitle(x.toLowerCase(), true)` | Title Case |
| `(x.match(/mønster/) \|\| [])[n]` | Hent ut (regex) |
| `x.replace(/mønster/g, 'tekst')` | Erstatt (regex) |
| `'tekst' + x`, `x + 'tekst'` | Legg til foran / bak |
| `x \|\| ''` | (ingen endring) |
| `a + ' ' + b`, `` `${a} (${b})` `` | Sett sammen (mal) |
| `x.slice(0, 10)`, `x.substring(0, 10)` | Hent ut (regex) |
| `x.split('tegn')[0]` | Hent ut (regex) |
| `ZU.xpathText(doc, '//…')`, `ZU.xpath(doc, '//…')[0]` | Element på siden, når uttrykket har en nøyaktig CSS-ekvivalent |
| `JSON.parse(text(doc, 'script[type="application/ld+json"]')).a.b` | JSON-LD |
| `el ? el.textContent : ''`, `if (el) item.felt = el.textContent` | Kilden, uten betingelse |
| `getMeta(doc, 'DC.Title')` | Det hjelpefunksjonen returnerer, når den bare beregner én verdi |
| En lokal variabel, f.eks. `let d = text(…); d = ZU.strToISO(d); item.date = d;` | Følges tilbake til uttrykkene over |

`Zotero.Utilities.navn` gjenkjennes på samme måte som `ZU.navn`. Oppryddinger kan være nestet i hverandre i vilkårlig rekkefølge.

En tilordning inni `if (/mønster/i.test(<verdi>)) { … }` (eller `if (!/mønster/i.test(…))`) gir **Bare når …** med den betingelsen. Mønsteret må ha flagget `i`, og verdien må være en kilde uten opprydding.

Andre vilkår vises ved feltet, men endres i koden.

Feltnavn oversettes mellom basisfelt og typespesifikke felt i Zoteros skjema: `item.publisher` på en rapport blir `institution`, `item.number` blir `reportNumber` osv. Med typeregler vurderes feltet mot typene blokken gjelder for.

Uten Embedded Metadata droppes `item.url = url`, siden utvidelsen legger det til automatisk.

### Personer

En `push` til `item.creators` gjenkjennes når den står inni en løkke over `doc.querySelectorAll('selektor')`:

| Mønster | Navneformat |
|---|---|
| `item.creators.push(ZU.cleanAuthor(navn, 'author'))` | Fornavn Etternavn |
| `item.creators.push(ZU.cleanAuthor(navn, 'author', true))` | Etternavn, Fornavn |
| `item.creators.push({ lastName: navn, creatorType: 'author', fieldMode: 1 })` | Organisasjon / ett felt |

En indre løkke over `….split(/mønster/)` gir **Del på (regex)**. `el.getAttribute('content')` på løkkevariabelen gir **Les** = `content`. Rollen hentes fra den andre parameteren eller `creatorType`.

Oppryddinger rundt navnet (`name = ZU.trimInternal(name).replace(…)`, eller rundt teksten fra elementet) gir **Opprydding av hvert navn**. En `push` utenfor en slik løkke, med navnet fra en kilde (`let authorName = getValueByLabel(doc, 'Departement')`), eller i en løkke over `<kilde>.split(/mønster/)`, gir **Hentes fra: Én verdi**.

### Emneord

`item.tags.push(…)` inni en løkke over `doc.querySelectorAll('selektor')` gir **Emneord-elementer**, med attributt, deling, oppryddinger og *Én verdi* på samme måte som for personer.

### Notater

`item.notes.push({ note: '<h2>Overskrift</h2><p>' + ZU.htmlSpecialChars(v).replace(/\n/g, '<br>') + '</p>' })`, slik utvidelsen lager det, gir et notat med overskriften og kilden til `v`. Andre notater gir advarselen *Legger til notater på en annen måte enn utvidelsen gjør*.

### Vedlegg

| Mønster | Gir |
|---|---|
| `item.attachments.push({ title: 'Snapshot', … })` eller `{ document: doc, … }` | Lagre øyeblikksbilde på |
| `item.attachments = item.attachments.filter(… 'Snapshot' …)` (med EM) | Lagre øyeblikksbilde av |
| Løkke over `doc.querySelectorAll('sel')` med `let fileURL = link.href` (eller `link.getAttribute('x')` og `new URL(…, url).href`) og `item.attachments.push({ url: fileURL, … })` | Vedleggsrad. `break` i løkken gir *Bare første treff*; `/mønster/i.test(fileURL)` gir adressefilteret |
| `push({ url: doc.querySelector('sel')?.href, mimeType: 'application/pdf', … })`, også via en variabel | Vedleggsrad, bare første treff |
| `title: 'Tekst'` | Fast tittel (standardtittelen for typen gir tom tittel) |
| `title: ZU.trimInternal(link.textContent) \|\| 'Tekst'` | Tittel fra lenketeksten, med reserve |
| `mimeType` | Type (PDF, Word, Excel, PowerPoint, EPUB, HTML); uten `mimeType`: *Annen fil*; `text/html` med `snapshot: false`: *Bare lenke* |

### Migrering fra eldre versjoner

Filer og prosjekter fra utvidelsens tidligere versjoner gjøres automatisk om til det nye formatet når de åpnes. Fra 0.3–0.4 (innstillingsformat 2) får personer og emneord *Hentes fra: Alle elementer som passer* og ingen oppryddinger, og listen over notater er tom. Fra 0.1–0.2 (innstillingsformat 1) gjøres i tillegg dette: den gamle *PDF-lenken* blir en vedleggsrad (PDF, bare første treff, fast tittel), og *Emneord-elementer* beholdes med tekst og uten deling. Filen på disk endres ikke før du laster ned en ny versjon.

## 7. Claude Code

Seksjonen **Claude Code** nederst i panelet lar Claude Code på din egen maskin forklare, analysere og rette koden. Den er valgfri; alt annet i utvidelsen virker uten.

### Koble til

En nettleserutvidelse kan ikke starte programmer. Derfor trengs et lite program, *broen*, som tar imot spørsmålet fra panelet og kjører Claude Code. Du trenger [Node.js](https://nodejs.org) 20 eller nyere og [Claude Code](https://code.claude.com/docs), der du er logget inn.

1. Klikk **Last ned claude-bridge.mjs** i panelet.
2. Åpne et terminalvindu i mappen filen ble lagret i, start broen og la vinduet stå åpent:

   ```bash
   node claude-bridge.mjs
   ```

3. Lim inn koden som vises, i feltet **Tilkoblingskode**, og klikk **Koble til**.

Koden er den samme neste gang, så du trenger bare å starte broen. `--new-token` lager en ny kode, `--port` bytter port, og `--claude <sti>` peker på Claude Code hvis det ikke blir funnet.

Broen er kjørt på Linux. Den har egen støtte for Windows, men den er ikke prøvd der ennå.

### Bruk

| Knapp | Hva Claude gjør |
|---|---|
| **Spør** | Svarer på det du skriver, eller lager en endring du beskriver. |
| **Forklar** | Forklarer koden, eller bare stedet du klikket **Forklar** ved. |
| **Analyser** | Går gjennom logikken panelet ikke forstår, og ser etter feil. |
| **Rett feil** | Finner og retter feil ut fra forhåndsvisningen, tester som feiler, og det du skriver. |
| **Gjør redigerbar** | Skriver om egendefinert kode til mønstre innstillingene kan vise. |

**Ingenting endres før du godkjenner det.** Et forslag vises som en sammenligning mellom gammel og ny kode. Du kan forkaste enkeltdeler, redigere teksten, og velge **Bruk forslaget** eller **Forkast alt**. Etterpå kan endringen angres. Panelet sier fra hvis forslaget har syntaksfeil, hvis deler av det ikke passet med koden, og hvis det legger til nettadresser koden ikke hadde fra før. Claude kan ta feil, så kontroller forhåndsvisningen og kjør testene.

### Hva som sendes

Spørsmålet går gjennom Claude Code til Anthropic, med din innlogging og ditt abonnement. Det inneholder koden, navnet og target, adressen til siden, resultatet fra forhåndsvisningen, tester som feilet, og de siste svarene. HTML-koden til siden sendes bare når du krysser av for det. Skript, stiler og innholdet i skjemafelt fjernes først, men siden kan likevel inneholde personopplysninger hvis du er innlogget.

Claude Code kjøres uten verktøy og i en tom mappe, så det kan ikke lese filer eller kjøre kommandoer på maskinen. Broen svarer bare på `127.0.0.1`, bare med riktig tilkoblingskode, og ikke til nettsider.

## 8. Typiske arbeidsflyter

**Fortsette på en translator du har laget med utvidelsen.** Åpne prosjektet under ☰, eller åpne filen med **Åpne… → Fra fil**. Arbeid videre som vanlig.

**Rette en translator etter at nettstedet har endret seg.** Åpne translatoren fra Zotero (*Translatorer for denne siden*) mens du står på en side fra nettstedet. Seksjonene med røde «0 treff» viser hvilke selektorer som har sluttet å virke. Velg elementene på nytt med ⌖, kontroller forhåndsvisningen, kjør testene med **Kjør alle tester**, og last ned filen. Tabellen *Selektorer på testsidene* viser om de nye selektorene virker på alle testsidene. Er importmeldingen oransje, kan noe av det som må rettes, ligge i egendefinert kode; se [kapittel 5](#5-to-måter-å-lagre-på).

**Legge til testcaser i en håndskrevet translator.** Åpne translatoren, gå til eksempelsidene og bruk **Legg til denne siden som test**. I Edge og Chrome er forventet resultat det den håndskrevne koden gir, kjørt med Zoteros motor.

**Finne ut om en translator fortsatt virker.** Åpne translatoren og bruk **Kjør alle tester**. Testene som ikke går gjennom, viser forskjellene linje for linje. Er endringen riktig (nettstedet har f.eks. endret en tekst), oppdaterer **Bruk det nye resultatet** testen.

**Rette logikk du ikke forstår.** Klikk **Forklar** ved stedet, eller beskriv problemet under *Claude Code* og velg **Rett feil**. Kontroller forslaget, bruk det, og kjør testene.

**Bruke en eksisterende translator som mal.** Åpne translatoren, klikk **Ny ID** under *Translator*, gi den et nytt navn og target, og tilpass innstillingene og koden.

## 9. Viktig om translator-ID og automatiske oppdateringer

Zotero identifiserer translatorer med translator-ID-en, ikke med navn eller filnavn.

- **Samme ID erstatter.** Lagres en endret translator med samme ID som en installert, erstatter den den installerte.
- **Automatiske oppdateringer kan overskrive lokale endringer.** Translatorer som kommer fra zotero/translators (`"inRepository": true`), oppdateres automatisk av Zotero når en nyere versjon publiseres. En lokalt endret utgave med samme ID vil da bli erstattet ved neste oppdatering som har nyere `lastUpdated`. Endringene bør derfor enten sendes inn til zotero/translators, eller translatoren bør få **Ny ID** og nytt navn hvis den skal være en varig, lokal variant.
- **Ny ID lager en ny translator.** Den gamle translatoren er fortsatt installert i Zotero og kan konkurrere med den nye om de samme sidene. Prioriteten (lavere tall vinner) avgjør hvilken som brukes; vurder å slette den gamle filen fra `translators`-mappen.
