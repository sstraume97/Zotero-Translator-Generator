# Brukerveiledning

[English](../user-guide.md) · **Norsk**

Denne veiledningen beskriver hvordan utvidelsen installeres og brukes, og gjennomgår alle innstillingene i sidepanelet i den rekkefølgen de vises. For å åpne og videreutvikle translatorer som allerede finnes, se [Redigere eksisterende translatorer](redigere-eksisterende.md).

## Innhold

1. [Installasjon](#1-installasjon)
2. [Rask start](#2-rask-start)
3. [Sidepanelet i oversikt](#3-sidepanelet-i-oversikt)
4. [Elementvelgeren](#4-elementvelgeren)
5. [Seksjonene og innstillingene](#5-seksjonene-og-innstillingene)
   - [5.1 Translator](#51-translator)
   - [5.2 Elementtype og grunnlag](#52-elementtype-og-grunnlag)
   - [5.3 Felt](#53-felt)
   - [5.4 Personer](#54-personer)
   - [5.5 Emneord](#55-emneord)
   - [5.6 Notater](#56-notater)
   - [5.7 Vedlegg](#57-vedlegg)
   - [5.8 Gjenkjenning](#58-gjenkjenning)
   - [5.9 Forhåndsvisning](#59-forhåndsvisning)
   - [5.10 Testcaser](#510-testcaser)
   - [5.11 Kode](#511-kode)
   - [5.12 Claude Code](#512-claude-code)
6. [Prosjekter og lagring](#6-prosjekter-og-lagring)
7. [Installere og teste translatoren i Zotero](#7-installere-og-teste-translatoren-i-zotero)
8. [Sende inn til zotero/translators](#8-sende-inn-til-zoterotranslators)
9. [Språk](#9-språk)
10. [Tillatelser og personvern](#10-tillatelser-og-personvern)

---

## 1. Installasjon

Utvidelsen er foreløpig ikke publisert i nettleserbutikkene. Last ned den nyeste pakken for nettleseren din fra [Releases](https://github.com/sstraume97/Zotero-Translator-Generator/releases/latest), eller [bygg den selv](#bygge-fra-kildekoden).

**Microsoft Edge**

1. Last ned `zotero-translator-generator-<versjon>-edge.zip`, og pakk den ut i en mappe du beholder. Utvidelsen slutter å virke hvis mappen flyttes eller slettes.
2. Åpne `edge://extensions`.
3. Slå på *Utviklermodus* (nederst til venstre).
4. Velg *Last inn upakket* og pek på mappen du pakket ut.

**Google Chrome**

1. Last ned `zotero-translator-generator-<versjon>-chrome.zip`, og pakk den ut i en mappe du beholder.
2. Åpne `chrome://extensions`.
3. Slå på *Developer mode* (øverst til høyre).
4. Velg *Load unpacked* og pek på mappen du pakket ut.

**Mozilla Firefox** (versjon 128 eller nyere)

1. Last ned `zotero-translator-generator-<versjon>-firefox.zip`. Den trenger ikke pakkes ut.
2. Åpne `about:debugging#/runtime/this-firefox`.
3. Velg *Load Temporary Add-on* og pek på zip-filen.
4. Første gang panelet åpnes på en nettside, vises knappen **Gi tilgang til nettsider**. Firefox behandler tilgang til nettsider som valgfri, og utvidelsen virker ikke før tilgangen er gitt.

Pakken er ikke signert av Mozilla. Firefox godtar den derfor bare som midlertidig tillegg, som fjernes når Firefox avsluttes og må lastes inn på nytt ved neste oppstart.

### Oppdatere

Utvidelsen oppdateres ikke av seg selv når den er installert slik. Last ned den nye pakken, bytt ut innholdet i mappen, og klikk **Last inn på nytt** (↻) på utvidelsessiden. Bruk den samme mappen, så beholdes prosjektene. Åpne faner må også lastes på nytt. Kontroller at versjonsnummeret nederst i panelet stemmer med den nyeste versjonen i [endringsloggen](CHANGELOG.md). Se også [Feilsøking](feilsoking.md#utvidelsen-virker-ikke-etter-en-oppdatering).

### Bygge fra kildekoden

Det krever [Node.js](https://nodejs.org/) versjon 22.12 eller nyere.

```bash
git clone https://github.com/sstraume97/Zotero-Translator-Generator.git
cd Zotero-Translator-Generator
npm install
npm run build:edge      # Microsoft Edge → .output/edge-mv3
npm run build           # Google Chrome  → .output/chrome-mv3
npm run build:firefox   # Mozilla Firefox → .output/firefox-mv3
```

Last inn mappen som over. I Firefox velger du filen `.output/firefox-mv3/manifest.json`.

### Åpne panelet

Panelet åpnes ved å klikke på utvidelsesikonet i verktøylinjen. I Edge og Chrome åpnes det som et sidepanel til høyre; i Firefox som en sidestolpe (sidebar). Panelet følger alltid fanen som er aktiv i samme vindu.

## 2. Rask start

Eksempelet under lager en translator for en rapportside med tittel, dato, rapportnummer og forfattere.

1. Gå til en rapportside på nettstedet og åpne panelet. Et nytt prosjekt opprettes automatisk med nettstedets domene som navn og en *target* som passer med domenet.
2. Fyll inn **Ditt navn (creator)** under *Translator*. Navnet huskes til senere prosjekter.
3. Velg **Rapport** under *Elementtype*.
4. Velg **Tittel (title)** i nedtrekkslisten *Legg til felt…*. Elementvelgeren starter automatisk; klikk på tittelen på nettsiden.
5. Gjenta for **Dato (date)** og **Rapportnummer (reportNumber)**. Datofeltet får oppryddingen *Dato → ISO* automatisk.
6. Hvis rapportnummeret inneholder mer tekst enn selve nummeret (f.eks. «Rapport IS-3021»), velg *+ opprydding → Hent ut (regex)* og skriv `IS-\d+`.
7. Åpne *Personer*, klikk **+ Legg til personer** og klikk på én av forfatterne på siden. Alle forfatterne med samme plassering fanges opp.
8. Åpne *Gjenkjenning* og klikk **Foreslå fra denne siden**, slik at translatoren bare slår til på rapportsider.
9. Kontroller *Forhåndsvisning*, og klikk **Legg til denne siden som test** under *Testcaser*.
10. Klikk **Last ned .js** under *Kode*, og installer filen i Zotero (se [kapittel 7](#7-installere-og-teste-translatoren-i-zotero)).

### Eksempel med flere dokumenttyper

Regjeringen.no har NOU-er, proposisjoner, rundskriv, veiledninger og nyheter på samme nettsted, og metataggen `DC.Type` sier hva siden er. Slik settes det opp:

1. Under *Elementtype og grunnlag*: velg **Flere dokumenttyper (regler)**.
2. Gi den første regelen navnet «NOU», elementtype **Bok**, betingelsen *Verdi på siden passer med*, kilden *Metatagg* `DC.Type` og mønsteret `^nou$`.
3. Legg til flere regler på samme måte (f.eks. «Rundskriv» → Statutt med `^(rundskriv|instruks|forskrift)$`), og velg **Standardtype** Nettside for sider som ikke passer.
4. Legg til felt som vanlig. For felt som bare gjelder noen typer, f.eks. serien «Norges offentlige utredninger», velg regelen under **Gjelder for**.
5. Under *Vedlegg*: legg til én rad for hoved-PDF-en (bare første treff) og én for vedleggene (alle treff, gjelder for NOU).

Et ferdig oppsett for Regjeringen.no, Stortinget og Lovdata ligger i mappen [`examples/`](../../examples/) og kan åpnes med **Åpne… → Fra fil**.

## 3. Sidepanelet i oversikt

**Topplinjen** viser navnet på prosjektet og tre knapper:

| Knapp | Funksjon |
|---|---|
| **Ny** | Oppretter et nytt, tomt prosjekt basert på siden du står på. Det forrige prosjektet ligger fortsatt under ☰. |
| **Åpne…** | Åpner en eksisterende translator fra fil, fra Zotero på maskinen eller fra zotero/translators på GitHub. Se [Redigere eksisterende translatorer](redigere-eksisterende.md). |
| **☰** | Viser lagrede prosjekter, sortert etter sist endret. Klikk på et prosjekt for å åpne det, eller 🗑 for å slette det fra utvidelsen. |

**Meldingsfelt** vises under topplinjen ved behov:

- **Rødt felt: «Klikk på et element på siden (Esc avbryter)…».** Elementvelgeren er aktiv. **Avbryt** stopper den.
- **Oransje felt: «Utvidelsen kan ikke lese denne siden».** Vises på sider utvidelsen ikke har lov til å lese, f.eks. nettleserens egne sider (`edge://`, `chrome://`, `about:`), utvidelsesbutikkene og PDF-visninger. Knappen **Gi tilgang til nettsider** ber nettleseren om tilgang; det er bare nødvendig i Firefox.
- **Importmelding.** Vises etter at en eksisterende translator er åpnet, og forklarer hva som ble gjenkjent. Lukkes med ×. Se [Redigere eksisterende translatorer](redigere-eksisterende.md#4-importmeldingen-og-advarslene).

**Seksjonene** kan foldes inn og ut ved å klikke på overskriften. Til høyre i overskriften vises et merke med status, f.eks. antall felt, antall treff eller hva siden gjenkjennes som.

Alle endringer lagres automatisk (se [kapittel 6](#6-prosjekter-og-lagring)), og forhåndsvisningen oppdateres fortløpende mens du skriver.

**Bunnlinjen** viser versjonsnummer, opphavsrett og lisens (GNU AGPL, versjon 3 eller senere), med lenke til kildekoden og lisensteksten. Der velger du også [språk](#9-språk).

## 4. Elementvelgeren

Elementvelgeren lar deg peke ut elementer direkte på nettsiden i stedet for å skrive CSS-selektorer selv. Den startes med knappen **⌖** ved siden av et selektorfelt, og automatisk når et nytt felt eller en ny personrad legges til.

### Bruk

| Handling | Virkning |
|---|---|
| Flytte musen over siden | Elementet under musepekeren markeres med en rød ramme, og en etikett viser tagg, id og klasser. |
| Klikke | Velger det markerte elementet. Klikket følger ikke lenker og aktiverer ikke knapper på siden. |
| **↑** (pil opp) | Flytter markeringen til foreldreelementet. Nyttig når elementet du vil ha, er dekket av et indre element. |
| **↓** (pil ned) | Flytter markeringen til det første underelementet. |
| **Enter** | Velger det markerte elementet (samme som å klikke). |
| **Esc** | Avbryter uten å endre noe. |
| **⌖** på nytt, eller **Avbryt** i panelet | Avbryter. |

### To moduser

Velgeren arbeider i én av to moduser, avhengig av hva den er startet fra:

- **Ett element** (felt, PDF-lenke, element som må finnes). Den foreslåtte selektoren peker ut nøyaktig det elementet du klikket på.
- **Like elementer** (personer, emneord, treff-lenker). Selektoren generaliseres til alle elementer av samme slag i samme område, f.eks. alle forfatterne i forfatterlisten. Mens du beveger musen, vises de andre elementene som ville blitt fanget opp, med stiplet ramme.

### Hvordan selektorene lages

Selektorene lages etter rådene i zotero/translators om å unngå det som ofte endres når et nettsted får nytt utseende:

1. **Stabile kjennetegn prioriteres:** `id` (hvis den ikke ser automatisk generert ut), deretter attributtene `itemprop`, `property`, `name`, `data-testid`, `data-test`, `role`, `rel`, `headers` og `for`, og til slutt inntil to meningsbærende klassenavn.
2. **Klasser som ignoreres:**
   - presentasjonsklasser fra CSS-rammeverk: `mt-4`, `col-md-6`, `d-flex`, `text-muted`, `bg-light`, `row`, `container`, `hidden`, `active`, `js-*`, `is-*`, `has-*` o.l.;
   - genererte klassenavn: `css-1x2y3z`, `sc-AxjAM`, `Title_title__a1B2c`;
   - klasser med mer enn to sifre.
3. **Kortest mulig:** velgeren går oppover i dokumentet bare så langt som nødvendig for at selektoren skal være entydig, og forsøker deretter å korte den ned.
4. **Posisjon brukes sist:** `:nth-of-type(n)` legges bare til når ingenting annet skiller elementet fra søsknene.

### Alternativer og kontroll

Etter at et element er valgt, vises **Alternativer:** under selektorfeltet: en entydig og en generalisert variant, hver med antall treff på siden i parentes. Holder du musen over et alternativ, markeres treffene på siden med blå ramme. Klikk på et alternativ for å bruke det.

Alle selektorfelt kan også redigeres for hånd. Mens musen er over feltet eller feltet har fokus, markeres alle treff på siden med blå ramme, og merket til høyre viser antall treff. Er merket rødt og viser «0 treff», finnes ikke selektoren på siden du står på.

## 5. Seksjonene og innstillingene

### 5.1 Translator

Metadata som havner i translatorens JSON-hode.

| Innstilling | Beskrivelse | Standardverdi |
|---|---|---|
| **Navn (label)** | Translatorens navn slik det vises i Zotero, og filnavnet ved nedlasting (`Navn.js`). Konvensjonen i zotero/translators er nettstedets eller utgiverens navn, f.eks. «Helsedirektoratet». | Domenet til siden prosjektet ble opprettet fra |
| **Ditt navn (creator)** | Forfatteren av translatoren. Brukes i hodet og i lisensblokkens copyright-linje. Verdien huskes og fylles inn i nye prosjekter. | Sist brukte navn |
| **Target (URL-regex)** | Regulært uttrykk som avgjør hvilke adresser Zotero i det hele tatt vurderer translatoren for. Under feltet vises ✓ *Passer med denne siden* eller ✗ *Passer ikke med denne siden*. Se merknaden under. | `^https?://(www\.)?domene\.no/` |
| **Prioritet** | Avgjør hvilken translator Zotero velger når flere passer; lavere tall vinner. 100 er standard for nettstedsspesifikke translatorer. Embedded Metadata har lavere prioritet (høyere tall), så en egen translator vinner over EM. | 100 |
| **Translator-ID** | Unik identifikator (UUID) som Zotero bruker til å skille translatorer fra hverandre. Kan ikke redigeres for hånd. | Ny tilfeldig UUID |
| **Ny ID** | Gir prosjektet en ny ID. Brukes når du har tatt utgangspunkt i en eksisterende translator og vil lage en *ny*, selvstendig translator i stedet for å erstatte den gamle. Prosjektet flyttes til den nye ID-en i lagringen. | – |

**Merknad om target.** Target bør være så vidt at den dekker alle sidene translatoren skal virke på (både enkeltsider og listesider), men ikke videre. Det er gjenkjenningen i [5.8](#58-gjenkjenning) som skiller mellom sidetyper innenfor target. Porten tas med automatisk hvis adressen har en (f.eks. `localhost:8765`).

**Viktig om translator-ID.** To translatorer med samme ID regnes som samme translator av Zotero. Lagres en fil med samme ID som en installert translator, erstatter den den installerte. Bruk **Ny ID** hvis det ikke er meningen.

### 5.2 Elementtype og grunnlag

Seksjonen avgjør hvilken elementtype translatoren lager, og om den bygger på Embedded Metadata. Merket i overskriften viser hvilken typeregel siden du står på, treffer.

<img src="screenshot-rules.png" alt="Typeregler for Regjeringen.no" width="420">

#### Én elementtype eller flere dokumenttyper

| Valg | Bruk |
|---|---|
| **Én elementtype** | Alle sider blir samme elementtype, f.eks. Rapport. Velg typen i listen **Elementtype**. Listen inneholder alle 37 elementtypene i Zoteros skjema (unntatt notat, vedlegg og kommentar). |
| **Flere dokumenttyper (regler)** | Nettstedet har ulike typer dokumenter som skal lagres som ulike elementtyper, f.eks. NOU-er som bøker og rundskriv som statutter. Elementtypen bestemmes per side av *typeregler*. |

#### Typeregler

Hver regel er ett kort med disse innstillingene:

| Innstilling | Beskrivelse |
|---|---|
| **Navn** | Et beskrivende navn, f.eks. «NOU» eller «Rundskriv». Navnet vises i panelet og i valget «Gjelder for», og brukes i forenklet form (f.eks. `nou`) som nøkkel i den genererte koden. |
| **Elementtype** | Elementtypen sider som passer med regelen, får. Flere regler kan ha samme elementtype, f.eks. NOU, proposisjon og melding som Bok, slik at de likevel kan få ulike felt. |
| **Betingelse** | Hvordan regelen kjenner igjen sidene (se under). |
| ↑ ↓ | Endrer rekkefølgen. **Den første regelen som passer, gjelder.** |
| × | Fjerner regelen. |

| Betingelse | Beskrivelse | Eksempel |
|---|---|---|
| **Verdi på siden passer med (regex)** | En verdi hentes fra siden med samme kilder som felt (element, metatagg, etikett, fast verdi, URL), og testes mot mønsteret. Store og små bokstaver behandles likt. | Metataggen `DC.Type` og mønsteret `^(nou\|proposisjon)$` |
| **URL passer med (regex)** | Adressen testes mot mønsteret (skiller mellom store og små bokstaver). | `/Beslutninger/Lovvedtak/` |
| **Element finnes** | Siden har et element som passer med selektoren. | `.case-header` |

Et kort med grønn ramme og merket *passer med denne siden* er regelen som gjelder for siden du står på. Merket i seksjonsoverskriften viser også *typeregel «…»* eller *standardtype*.

**Sider som ikke passer med noen regel** kan enten **få standardtypen** (velges i **Standardtype**, f.eks. Nettside) eller **ikke gjenkjennes**. Det siste passer når translatoren bare skal virke på bestemte dokumenttyper.

Når typeregler er i bruk, får felt, personer og vedlegg valget **Gjelder for** (se [5.3](#53-felt)). Hver regel vises som en knapp, i tillegg til *alle typer* og *Standardtype*. Uten valgte knapper gjelder innstillingen for alle typer.

Går du tilbake til **Én elementtype**, fjernes reglene.

#### Embedded Metadata

| Innstilling | Beskrivelse |
|---|---|
| **Start med Embedded Metadata (EM), og overstyr bare feltene nedenfor** | Når avkrysset, kjører translatoren først Embedded Metadata på siden og retter deretter bare opp feltene du har mappet. |

**Når bør EM brukes?** Når siden har standardiserte metatagger (typisk `citation_title`, `citation_author`, `DC.title` o.l.), henter EM som regel de fleste feltene riktig på egen hånd, og translatoren trenger bare å rette opp det EM gjør feil eller ikke finner. zotero/translators anbefaler denne fremgangsmåten når den er mulig. Panelet viser en grønn melding når siden ser ut til å egne seg for EM.

Med EM avkrysset endres oppførselen slik:

- Et mappet felt overstyrer EMs verdi **bare hvis translatoren finner en verdi** på siden. Finner den ingenting, beholdes EMs verdi. (Faste verdier overstyrer alltid.)
- Hvis minst én personrad gjelder for siden, erstattes EMs personer av dine.
- Hvis emneord-selektoren er fylt ut, erstattes EMs emneord av dine.
- EM legger selv til øyeblikksbilde og eventuell PDF. Er *Lagre øyeblikksbilde* skrudd av, fjernes EMs øyeblikksbilde. Gjelder en PDF-rad under *Vedlegg* for siden, fjernes EMs PDF.
- `url` settes av EM og legges ikke til automatisk.
- Med typeregler settes elementtypen på EM før EM kjøres.
- Den omtrentlige forhåndsvisningen i Firefox viser bare dine egne felt, ikke det EM ville ha funnet. I Edge og Chrome vises begge.

**Metadata på denne siden (N).** En sammenfoldet liste over alle metataggene på siden (`<meta name=…>` og `<meta property=…>`), med nøkkel og verdi. Tekniske tagger som `viewport`, `robots` og `theme-color` er utelatt. Velg et felt i nedtrekkslisten *Bruk for felt…* på en rad for å legge til en mapping som leser taggens `content`. Listen viser også om siden har JSON-LD (`<script type="application/ld+json">`). Verdier derfra hentes med kilden [JSON-LD](#json-ld).

### 5.3 Felt

Hver mapping henter én verdi og legger den i ett felt på elementet.

**Legge til et felt.** Velg et felt i nedtrekkslisten **Legg til felt…** nederst i seksjonen. Listen viser alle felt som finnes for minst én av elementtypene i bruk. Elementvelgeren starter automatisk når feltet legges til.

**Automatiske oppryddinger.** Enkelte felt får en passende opprydding når de legges til:

| Felt | Opprydding |
|---|---|
| `date`, `dateDecided`, `dateEnacted`, `issueDate`, `filingDate`, `accessDate` | Dato → ISO |
| `DOI` | Rens DOI |
| `ISBN` | Rens ISBN |
| `ISSN` | Rens ISSN |

**Hver feltrad** består av:

- **Overskrift** med feltets navn på norsk/engelsk, det tekniske feltnavnet og × for å fjerne raden.
- **Kilde**, med innstillinger som avhenger av kilden (se under).
- **+ hvis tom, bruk …** (valgfritt): reservekilder, se under.
- **Oppryddinger** (valgfritt).
- **Bare når …** (valgfritt): en betingelse for at feltet skal settes, se under.
- **Gjelder for** (bare med typeregler).
- **Verdi:** den ferdige verdien på siden du står på, etter reservekilder og opprydding. «(tom)» betyr at ingen verdi ble funnet. Er et regex-mønster i en opprydding ugyldig, vises feilmeldingen her i rødt. Gjelder ikke feltet for typen til siden du står på, står det *Gjelder ikke for typen til denne siden*, og raden vises nedtonet.

**Feltnavn og elementtyper.** Et felt oversettes automatisk til riktig navn for hver elementtype: *title* blir `nameOfAct` for statutter og `caseName` for saker, *date* blir `dateEnacted` for statutter, og *publisher* blir `institution` for rapporter. Finnes ikke feltet for en av typene raden gjelder for, står det *Ikke et felt for: …*; feltet utelates da for de typene. En rad med rød ramme og teksten *Ikke et felt for denne elementtypen* gjelder ingen av typene og blir utelatt fra koden.

Mappes samme felt flere ganger for samme type, gjelder den første raden; de øvrige ignoreres både i forhåndsvisningen og i koden. Med typeregler kan det samme feltet derimot ha ulike rader for ulike typer.

#### Kilder

| Kilde | Beskrivelse | Innstillinger |
|---|---|---|
| **Element på siden** | Leser tekst eller et attributt fra et HTML-element. | CSS-selektor (med ⌖ og treffteller), **Les**, **Ignorer elementer** og **Alle treff** (se under). |
| **Metatagg** | Leser `content` fra en metatagg. | Nedtrekksliste over metataggene på siden. |
| **Etikett i faktaboks** | Finner et element med teksten (f.eks. «Dato») og leser verdien ved siden av. Se under. | Etikettens tekst. |
| **JSON-LD (schema.org)** | Leser en verdi fra sidens JSON-LD, f.eks. `headline` eller `author.name`. Se under. | Sti, med forslag fra siden. |
| **Fast verdi** | Samme tekst på alle sider, f.eks. utgiver eller sted. | Tekstfelt. |
| **Sidens URL** | Adressen til siden. Nyttig sammen med *Hent ut (regex)*, f.eks. for å hente et ID-nummer fra adressen. | – |
| **Sett sammen (mal)** | Setter sammen flere verdier til én tekst, f.eks. «Lov 20. mai 2005 nr. 28 om straff». Se under. | Mal og én kilde per del. |

**Les** (for *Element på siden*) avgjør hva som hentes fra elementet:

| Valg | Henter |
|---|---|
| **tekst** | Elementets tekstinnhold, med overflødige mellomrom og linjeskift fjernet. |
| `href`, `src` | Lenkemålet eller bildekilden som **fullstendig adresse** (relative lenker gjøres om). |
| `content`, `datetime`, `title`, `alt`, `value` | Attributtets verdi slik den står i HTML-en. |
| Attributter fra det valgte elementet | Etter et klikk i elementvelgeren føyes også andre verdibærende attributter elementet har til listen, f.eks. `data-doi`, `data-date` eller `aria-label`. |
| **annet attributt…** | Spør etter navnet på et vilkårlig attributt. |

Når et element velges med elementvelgeren, velges **Les** automatisk: `content` for metatagger, `datetime` hvis elementet har det (typisk `<time>`), `src` for bilder, `href` for feltet `url` når elementet er en lenke, og ellers tekst.

**Ignorer elementer** (bare for tekst, ikke sammen med *Alle treff*): en CSS-selektor for elementer *inni* treffet som skal fjernes før teksten leses, f.eks. `h2, .les-mer` for å fjerne en overskrift og en «Les mer»-lenke fra et sammendrag. Flere selektorer skilles med komma.

**Alle treff, skilt med** (avkrysning): leser alle elementene selektoren treffer, og slår verdiene sammen med skilletegnet i feltet (standard `, `). Skriv `\n` for linjeskift, f.eks. for historikk i *Ekstra* (`extra`). Tomme verdier hoppes over. Uten avkrysning brukes det første treffet.

**Etikett i faktaboks** leter etter et element (`dt`, `th`, `td`, `strong`, `b`, `label`, `span` eller `div`) med nøyaktig den oppgitte teksten, uten hensyn til store og små bokstaver og et eventuelt kolon på slutten. Verdien er teksten i elementet rett etter (`<dt>Dato</dt><dd>…</dd>`, `<th>Dato</th><td>…</td>`), eller, hvis det ikke finnes, resten av teksten i det omsluttende elementet (`<p><strong>Dato:</strong> 12. mars 2024</p>`). Kilden er nyttig når faktabokser mangler faste klasser, slik som på Lovdata.

#### Sett sammen (mal)

En mal er en tekst med plassholdere: `{navn}` settes inn med verdien til delen med det navnet. Tekst i hakeparenteser `[ … ]` utelates når en av verdiene inni er tom. Mellomrom som blir til overs når en verdi mangler, fjernes.

Eksempelet fra Lovdata lager hele lovtittelen:

| Del | Kilde og opprydding | Verdi |
|---|---|---|
| Mal | `{type} {dato} [nr. {nr}] {tittel}` | – |
| `{type}` | Sidens URL → *Hent ut (regex)* `/(lov\|forskrift)/` → *Slå opp i tabell* (`lov = Lov`, `forskrift = Forskrift`) | «Lov» |
| `{dato}` | Etikett «Dato» → *Hent ut (regex)* `\d{4}-\d{2}-\d{2}` → *Skriv ut dato* (norsk) | «20. mai 2005» |
| `{nr}` | Etikett «Dato» → *Hent ut (regex)* `\d{4}-\d{2}-\d{2}-(\d+)` | «28» |
| `{tittel}` | Element `title` → *Erstatt* ` - Lovdata` og `^Lov\s+` med ingenting | «om straff (straffeloven)» |
| **Resultat** | | «Lov 20. mai 2005 nr. 28 om straff (straffeloven)» |

Har loven ikke nummer, blir resultatet «Lov 20. mai 2005 om straff (straffeloven)», fordi `[nr. {nr}]` utelates.

Når malen skrives, legges det til en del for hver ny plassholder. Hver del har egen kilde, egne reservekilder og egne oppryddinger, som et felt, men en del kan ikke selv være en mal. Navn på plassholdere kan bare inneholde bokstavene a–z, sifre og `_` (skriv `{ar}`, ikke `{år}`). Deler som ikke lenger står i malen, merkes *står ikke i malen* og kan fjernes med ×.

#### JSON-LD

Mange nettsteder har metadata som JSON-LD (schema.org) i en `<script type="application/ld+json">`. Kilden leser en verdi etter en sti med punktum, f.eks. `headline`, `datePublished`, `author.name` eller `isPartOf.issn`. Feltet foreslår stiene som finnes på siden du står på, med en eksempelverdi.

- Et `@graph` med flere objekter gjennomsøkes, og det første objektet der stien gir en verdi, brukes.
- Lister følges automatisk: `author.name` gir navnene til alle forfatterne, skilt med `; `. Med *Del på* `;` under *Personer* blir hver av dem én person.
- JSON-LD som ikke kan leses, hoppes over.

Embedded Metadata leser også JSON-LD. Kilden er nyttig når du ikke bygger på EM, eller vil overstyre ett felt.

#### Bare når … (betingelse)

Med **Bare når …** settes feltet bare når en verdi på siden passer (eller ikke passer) med et mønster. Verdien velges med samme kilder som ellers, og mønsteret er et regulært uttrykk der store og små bokstaver behandles likt.

Eksempel fra Regjeringen.no: *Kort tittel* settes til `og:title` («NOU 2026: 6») bare når `DC.Title` passer med ` - `, altså når dokumentet har en undertittel.

Er betingelsen ikke oppfylt på siden du står på, står det *Betingelsen er ikke oppfylt på denne siden, så feltet settes ikke.* Med Embedded Metadata beholdes da verdien fra EM. Som for andre felt gjelder den første raden for et felt; en senere rad for samme felt brukes ikke selv om betingelsen på den første ikke er oppfylt.

#### Reservekilder

**+ hvis tom, bruk …** legger til en reservekilde under hovedkilden. Er hovedkilden tom på en side, prøves reservekildene i rekkefølge, og den første med verdi brukes. Oppryddingene gjelder resultatet. Eksempel: tittel fra `DC.Title`, reserve `og:title`, reserve `<title>`. En reservekilde fjernes med ×.

#### Oppryddinger

Oppryddinger legges til med **+ opprydding** og utføres i rekkefølge ovenfra og ned. Hver kan fjernes med ×.

| Opprydding | Virkning | Innstillinger | Eksempel |
|---|---|---|---|
| **Hent ut (regex)** | Beholder bare den delen av verdien som passer med mønsteret. Har mønsteret en gruppe i parentes, beholdes den første gruppen; ellers hele treffet. Ingen treff gir tom verdi. | mønster | `IS-\d+` på «Rapport IS-3021» → «IS-3021»; `IS-(\d+)` → «3021» |
| **Erstatt (regex)** | Erstatter alle treff av mønsteret. `$1` osv. i erstatningen viser til grupper. En tom erstatning fjerner treffet. | mønster, erstatning | `\s+-\s+Helsedirektoratet$` → «» fjerner «- Helsedirektoratet» på slutten |
| **Dato → ISO** | Gjør om en dato til `ÅÅÅÅ-MM-DD` (eller `ÅÅÅÅ-MM`/`ÅÅÅÅ`) med Zoteros `ZU.strToISO`. Forstår Zotero ikke datoen, beholdes den opprinnelige teksten. | – | «12. mars 2024» → «2024-03-12» |
| **Rens DOI** | Plukker ut en DOI (`10.xxxx/…`) fra teksten. | – | «doi: https://doi.org/10.1000/xyz» → «10.1000/xyz» |
| **Rens ISBN** | Plukker ut et ISBN-10 eller ISBN-13 og fjerner bindestreker. | – | «ISBN 978-82-8081-123-4» → «9788280811234» |
| **Rens ISSN** | Plukker ut et ISSN på formen `NNNN-NNNN`. | – | «ISSN 0029-2001» → «0029-2001» |
| **Title Case** | Gjør teksten om til små bokstaver og deretter engelsk tittelskrift med `ZU.capitalizeTitle`. Egnet for titler skrevet med STORE BOKSTAVER; ikke egnet for norske titler. | – | «VEILEDER OM AUTISME» → «Veileder om Autisme» |
| **Legg til foran** | Setter tekst foran verdien. | tekst | «IS » + «3021» → «IS 3021» |
| **Legg til bak** | Setter tekst etter verdien. | tekst | «3021» + «/2024» → «3021/2024» |
| **Slå opp i tabell** | Bytter ut verdien med verdien i en tabell. Verdier som ikke står i tabellen, beholdes eller blir tomme. | navn på tabellen, én linje per verdi (`verdi = erstatning`), hva som skjer med verdier som ikke står der | `hr` → «Norges Høyesterett» |
| **Skriv ut dato** | Skriver en dato ut med månedsnavn, på norsk eller engelsk. Tar alle datoformater som *Dato → ISO* forstår. En dato Zotero ikke forstår, beholdes. | norsk eller engelsk | «2005-05-20» → «20. mai 2005» / «May 20, 2005» |

Mønstrene er JavaScript-regulære uttrykk. Skråstrek (`/`) trenger ikke escapes. *Hent ut* og *Erstatt* skiller mellom store og små bokstaver med mindre mønsteret selv sier noe annet (f.eks. `[Ii]S-\d+`).

**Tabeller.** Oppslaget skiller mellom store og små bokstaver og må passe med hele verdien. Tabellen blir en egen variabel øverst i koden, med navnet skrevet med store bokstaver (`Domstoler` → `DOMSTOLER`). Tabellen redigeres i tekstfeltet og lagres når feltet forlates; linjer uten `=` hoppes over, og står en verdi flere ganger, gjelder den første. To ulike tabeller med samme navn får `_2` osv. i koden.

**Tips: verdier som tas bort.** En *Erstatt*-opprydding som gir tom verdi, gjør at feltet ikke settes. Det kan brukes til å fjerne kjente ubrukelige verdier, f.eks. `^regjeringen\.no$` for en utgiver som bare er nettstedets navn.

### 5.4 Personer

Personer (forfattere, redaktører, oversettere osv.) legges til med **+ Legg til personer**. Elementvelgeren starter i modus *like elementer*, slik at alle forfatterne i en liste fanges opp med ett klikk. Hver rad gjelder én rolle; bruk flere rader for flere roller.

| Innstilling | Beskrivelse |
|---|---|
| **Rolle** | Personens rolle, f.eks. Forfatter, Redaktør eller Oversetter. Listen viser rollene som finnes for elementtypene i bruk. |
| **Hentes fra** | *Alle elementer som passer* (standard): hvert element selektoren treffer, gir ett navn (eller flere med *Del på*). *Én verdi*: navnet eller navnene hentes fra én kilde, som for felt: etikett i faktaboks, metatagg, JSON-LD, mal osv. |
| **Selektor** | Elementene som inneholder navnene. Hvert treff blir én person (eller flere, se *Del på*). |
| **Les** | *tekst* (standard) eller et attributt: `content` for metatagger (f.eks. `meta[name="DC.Creator"]`), `title`, `alt`, `aria-label`. Velges automatisk når du peker på en metatagg. |
| **Kilde** | Med *Én verdi*: kilden, med de samme valgene som for felt (uten reservekilder). |
| **Navneformat** | Hvordan navnet er skrevet på siden (se tabellen under). |
| **Del på (regex)** | Brukes når flere navn står i samme element, f.eks. «Kari Nordmann, Ola Normann og Per Hansen». Verdien deles på mønsteret, og hver del blir én person. Tomme deler hoppes over. Store og små bokstaver behandles likt. |
| **Opprydding av hvert navn** | Oppryddinger som utføres på hvert navn etter delingen, f.eks. *Erstatt* for å fjerne en tittel som «Dommer» foran navnet. Samme oppryddinger som for felt. |
| **Gjelder for** | Bare med typeregler, f.eks. departementet som institusjonell forfatter bare for rundskriv. |

| Navneformat | Tolkning | Eksempel |
|---|---|---|
| **Fornavn Etternavn** | Siste ord er etternavn, resten fornavn. | «Kari Nordmann» → Nordmann, Kari |
| **Etternavn, Fornavn** | Det som står før kommaet, er etternavn. | «Hansen, Per» → Hansen, Per |
| **Organisasjon / ett felt** | Hele teksten lagres som ett navn uten oppdeling (Zoteros «enkeltfelt»-modus). Brukes for institusjoner og organisasjoner. | «Helsedirektoratet» → Helsedirektoratet |

Initialer får punktum automatisk (f.eks. «J R Smith» → «Smith, J. R.»), og overflødige skilletegn i begynnelsen og slutten fjernes.

**Eksempler på *Del på*:**

| Tekst på siden | Mønster |
|---|---|
| «Kari Nordmann, Ola Normann og Per Hansen» | `,\|\bog\b` |
| «Smith, J.; Jones, K.» (med *Etternavn, Fornavn*) | `;` |
| «A. Author and B. Author» | `\band\b\|,` |
| «Nordmann K / Normann O» | `/` |

**Eksempler fra Lovdata og Regjeringen.no:**

| Tekst på siden | Innstillinger | Personer |
|---|---|---|
| Faktaboks «Departement: Justis- og beredskapsdepartementet» | *Én verdi*, etikett «Departement», *Organisasjon* | Justis- og beredskapsdepartementet |
| «Dommerne Wenche Elizabeth Arntzen, Erik Thyness … og Hilde Indreberg.» | Selektor `#metaField_rettsmedlemmer`, *Del på* `,\s*\|\s+og\s+`, *Erstatt* `^(Dommerne\|Dommer\|…)\s+` og `\.$` med ingenting | Fem personer, fornavn og etternavn |
| `DC.Description` «Innovasjons- og samskapingsutvalget ble oppnevnt …» | *Én verdi*, metatagg `DC.Description`, *Hent ut (regex)* som finner «…utvalget», *Organisasjon* | Innovasjons- og samskapingsutvalget |

Nederst på raden vises personene som ble funnet med denne rollen, og merket på seksjonsoverskriften viser totalt antall personer.

### 5.5 Emneord

| Innstilling | Beskrivelse |
|---|---|
| **Hentes fra** | *Alle elementer som passer* (standard) eller *Én verdi* (se [Personer](#54-personer)). |
| **Emneord-elementer** | Selektor for elementene som inneholder emneordene (typisk lenkene i en «Tema»- eller «Stikkord»-liste, eller metatagger som `meta[name="DC.Subject"]`). Hvert treff gir ett emneord, eller flere med *Del på*. Elementvelgeren arbeider i modus *like elementer*. |
| **Les** | *tekst* (standard) eller et attributt (`content` for metatagger, `title`, `alt`). |
| **Del på (regex)** | Deler hver verdi i flere emneord, f.eks. `,` for «Arbeidsliv, Forskning, Kultur». Tomme deler hoppes over. |
| **Opprydding av hvert navn eller emneord** | Oppryddinger for hvert emneord etter delingen. |

Gjentatte metatagger (flere `<meta name="DC.Subject">`) gir ett emneord per tagg uten *Del på*. Emneordene som ble funnet, vises under innstillingene. La selektoren stå tom for å ikke hente emneord.

Eksempel fra Lovdata: stikkordene i en dom står som tekst før en rekke lenker («Strafferett. Grovt bedrageri. Reindrift.»). Med *Én verdi*, elementet `#metaField_stikkord` med *Ignorer elementer* `a`, og *Del på* `\.\s*`, blir hvert stikkord ett emneord.

### 5.6 Notater

Notater lagres sammen med elementet i Zotero, f.eks. henvisningene i en dom eller en innholdsfortegnelse. Et notat legges til med **+ Legg til notat**, og elementvelgeren starter.

| Innstilling | Beskrivelse |
|---|---|
| **Overskrift** | Valgfri overskrift øverst i notatet. |
| **Kilde, reservekilder og oppryddinger** | Som for felt, også mal, alle treff og *Ignorer elementer*. |
| **Gjelder for** | Bare med typeregler. |

Teksten legges i et avsnitt; tegn som `<` og `&` vises som tekst, og linjeskift (`\n`, f.eks. fra *Alle treff, skilt med* `\n` eller en *Erstatt*-opprydding) blir linjeskift i notatet. Et tomt notat lagres ikke. Nederst på raden vises teksten på siden du står på.

Eksempel fra Lovdata: *Henvisninger i teksten* fra `#metaField_henvisning`, med *Erstatt* `\s*\|\s*` → `\n`, gir ett notat med én lov per linje.

### 5.7 Vedlegg

| Innstilling | Beskrivelse | Standardverdi |
|---|---|---|
| **Lagre øyeblikksbilde av siden** | Lagrer en kopi av nettsiden som vedlegg («Snapshot»). Siden er allerede lastet, så dette krever ingen ny nedlasting. | På |
| **Filer og lenker** | En liste over regler for filer og lenker som skal legges ved (se under). | Tom |

Merket på seksjonsoverskriften viser hvor mange vedlegg siden du står på får, inkludert øyeblikksbildet.

<img src="screenshot-files.png" alt="Vedlegg for NOU 2026: 6" width="420">

#### Filer og lenker

**+ Legg til fil eller lenke** lager en ny rad og starter elementvelgeren. Hver rad har disse innstillingene:

| Innstilling | Beskrivelse |
|---|---|
| **Type** | PDF, Word, Excel, PowerPoint, EPUB, HTML, *Annen fil* eller *Bare lenke (ingen nedlasting)*. Typen bestemmer MIME-typen Zotero får, og dermed hvordan filen behandles. *Bare lenke* lagrer adressen som en lenke uten å laste ned noe. |
| **Bare første treff / Alle treff** | Om bare den første passende adressen, eller alle, skal legges ved. |
| **Selektor** | Elementene som har adressen, vanligvis lenker (f.eks. `a[href*="/contentassets/"]`). Merket viser hvor mange vedlegg raden gir på siden du står på. |
| **Adresse fra** | `href` (standard) eller `src` leses som fullstendig adresse; `content`, `data-href` og `data-url` leses som attributt og gjøres om til fullstendig adresse ut fra sidens adresse. Bruk `content` for metatagger som `<meta name="citation_pdf_url">`. |
| **Bare adresser som passer med (regex)** | Filtrerer adressene, uten hensyn til store og små bokstaver. **Filtrer på filendelse** fyller inn et filter for typen (f.eks. `\.pdf$` eller `\.docx?$`). Tomt filter tar med alle adresser. |
| **Tittel fra lenketeksten / Fast tittel** | Tittelen hentes fra lenketeksten (f.eks. «Vedlegg 1: Forskernotat»), eller er alltid den faste tittelen. |
| **Tittel (reserve) / Fast tittel** | Tittelen som brukes når lenken ikke har tekst (eller alltid, med fast tittel). Tomt felt gir standardtittelen for typen: «Full Text PDF», «Word Document», «Spreadsheet», «Presentation», «EPUB», «Full Text HTML», «Attachment» eller «Link». |
| **Gjelder for** | Bare med typeregler. |

Under raden vises vedleggene den gir på siden du står på, med tittel og filnavn.

**Duplikater.** Samme adresse legges bare ved én gang, uansett hvor mange rader som finner den. Radene behandles i rekkefølge ovenfra, så den første raden som finner en adresse, bestemmer tittel og type. Det gjør det mulig å kombinere rader, f.eks. slik som for NOU-er på regjeringen.no:

1. PDF, *bare første treff*, filter `\.pdf$`: hoveddokumentet.
2. PDF, *alle treff*, filter `\.pdf$`, gjelder for NOU: alle vedleggene (hoveddokumentet er allerede tatt).
3. Word, *bare første treff*, filter `\.docx$`.

zotero/translators anbefaler generiske vedleggsnavn («Snapshot», «Full Text PDF») uten nettstedets navn. For eget bruk kan lenketekster som «Vedlegg 1: …» være mer informative. Om Zotero faktisk laster ned filene, avhenger av innstillingene i Zotero.

### 5.8 Gjenkjenning

Gjenkjenningen avgjør hva translatoren svarer når Zotero spør om den kan lagre noe fra siden (funksjonen `detectWeb`): en elementtype (enkeltside), «multiple» (listeside) eller ingenting. Merket på overskriften viser hva siden du står på, gjenkjennes som: *gjenkjent som «Rapport»*, *flere (N treff)* eller *ikke gjenkjent*.

| Innstilling | Beskrivelse |
|---|---|
| **Elementsider: URL må passe med (regex)** | Regulært uttrykk som adressen må passe med for at siden skal regnes som en enkeltside. ✓ eller ✗ viser om siden du står på passer. |
| **Foreslå fra denne siden** | Lager et mønster fra adressen du står på: stien beholdes, og siste ledd byttes ut med et jokertegn (`\d+` hvis siste ledd er et tall, ellers `[^/?#]+`). `/rapporter/veileder-om-autisme` blir `/rapporter/[^/?#]+`. |
| **Elementsider: element må finnes** | Selektor for et element som bare finnes på enkeltsider, f.eks. artikkelens tittel eller metadataboksen. |
| **Liste-/søkesider (flere elementer)** | Slår på støtte for sider med flere treff (søkeresultater, innholdsfortegnelser, arkivlister). Zotero viser da en liste der brukeren velger hvilke elementer som skal lagres, og translatoren henter hver valgte side. |
| **Treff-lenker** | Selektor for lenkene til de enkelte treffene. Hver lenke må ha både adresse og tekst; teksten vises i Zoteros valgliste. Velger du et element som ikke er en lenke (f.eks. hele treffraden), legges ` a` til automatisk, slik at selektoren peker på lenkene inni. De første åtte treffene vises under feltet. |

**Slik kombineres innstillingene:**

| URL-mønster eller element satt? | Listesider på? | Resultat |
|---|---|---|
| Nei | Nei | Alle sider innenfor target regnes som enkeltsider. |
| Ja | Nei | Sider som oppfyller *alle* betingelsene, er enkeltsider; andre gjenkjennes ikke. |
| Ja | Ja | Enkeltsider som over; ellers regnes siden som listeside hvis den har treff-lenker. |
| Nei | Ja | Sider med treff-lenker er listesider; alle andre er enkeltsider. Panelet viser et tips om å legge til en betingelse, siden en enkeltside med f.eks. en liste over relaterte saker ellers kan bli tatt for en listeside. |

Når både URL-mønster og element er satt, må begge være oppfylt.

### 5.9 Forhåndsvisning

Viser resultatet av translatoren på siden du står på. I Edge og Chrome kjøres selve translatorfilen, slik den lastes ned, med Zoteros egen oversettelsesmotor ([zotero/translate](https://github.com/zotero/translate) og [zotero/utilities](https://github.com/zotero/utilities)). Resultatet er derfor det samme som Zotero ville lagret, med to forskjeller: vedlegg lastes ikke ned, og `accessDate` (dato for tilgang) er fjernet, slik Zoteros testkjører også gjør. Forhåndsvisningen oppdateres automatisk når innstillingene endres, når du bytter fane og når siden lastes på nytt.

Motoren gir mer enn en tilnærming ut fra innstillingene:

- Felt fra Embedded Metadata (EM) vises, sammen med dine egne.
- Zoteros egen behandling er med: `libraryCatalog` (katalog), `shortTitle` (kort tittel) laget fra tittelen, fjerning av felt som ikke finnes for elementtypen, og Zoteros egne utgaver av hjelpefunksjonene (datotolking, navnedeling, DOI/ISBN-rensing).
- Feil som stopper lagringen i Zotero, vises som en oransje melding, f.eks. «No title specified for item» når tittelen mangler.
- Med **Rediger koden** vises resultatet av koden slik den står, også egendefinert kode og egne hjelpefunksjoner.

Meldinger over resultatet:

| Melding | Betydning |
|---|---|
| **Målet (target) passer ikke med denne adressen …** | Zotero tilbyr bare translatoren på adresser som passer med *Target* (se [5.1](#51-translator)). Resultatet vises likevel, så du kan arbeide videre. |
| **detectWeb gjenkjenner ikke denne siden.** | Siden oppfyller ikke betingelsene under *Gjenkjenning* eller typereglene. |
| **Listeside med *n* treff …** | Siden er en liste- eller søkeside. Panelet viser treffene; i Zotero velger brukeren blant dem. |
| **Feil: …** | Translatoren eller Zotero stoppet med en feil. Meldingen kommer fra Zotero og er på engelsk. |
| **Feilsøkingslogg (*n*)** | Meldinger translatoren skriver med `Z.debug()`, og advarsler fra motoren. Klikk for å vise. |

Med typeregler gjelder forhåndsvisningen typen siden du står på, og merket i *Elementtype og grunnlag* viser hvilken regel som traff. Bytt til en side av en annen type for å kontrollere den.

**Firefox** har ikke sandkassesider for utvidelser, og motoren trenger en slik side for å kjøre translatorkode. Der vises i stedet utvidelsens egen, omtrentlige forhåndsvisning av innstillingene, med merknaden «Omtrentlig». Den bruker forenklede hjelpefunksjoner, viser ikke felt fra EM og kan ikke vise hva egendefinert kode gjør.

### 5.10 Testcaser

Testcaser er eksempelsider med forventet resultat. De lagres nederst i translatorfilen (`testCases`) og brukes av Scaffold og av zotero/translators' automatiske tester til å oppdage når et nettsted har endret seg.

| Handling | Virkning |
|---|---|
| **Legg til denne siden som test** | Legger til siden du står på, med resultatet fra forhåndsvisningen som forventet resultat, renset slik Scaffold gjør. Er siden en listeside, lagres forventet resultat som «multiple». Knappen er grå når siden ikke gjenkjennes eller ikke gir noe element. |
| **Oppdater testen for denne siden** | Vises i stedet når siden allerede har en test, og erstatter det forventede resultatet. |
| **Vent på skript** | For sider som bygger innholdet med JavaScript. Testen får `defer: true`, og *Kjør alle tester* åpner siden i en bakgrunnsfane og venter fem sekunder før translatoren kjøres. |
| × | Fjerner testen. |
| **Kjør alle tester** | Kjører translatoren på hver testside og sammenligner med forventet resultat, se under. |

Testcaser fra en translator som er åpnet, beholdes og vises i listen.

#### Kjør alle tester

Hver testside hentes på nytt med en vanlig HTTP-forespørsel, slik Zoteros egen testkjører gjør, og translatoren kjøres med Zoteros motor. Resultatet sammenlignes etter de samme reglene som i Zotero: felt som ikke gjelder for elementtypen, `accessDate` og adressene til vedlegg tas ikke med, emneord sorteres, og forskjeller som bare gjelder mellomrom, regnes ikke som avvik. På listesider oversettes de tre første treffene, men bare «multiple» sammenlignes.

Under hver test vises resultatet:

| Resultat | Betydning |
|---|---|
| ✓ **OK** | Resultatet er som forventet. |
| ✗ **Ikke gjenkjent** | `detectWeb` gjenkjente ikke siden. |
| ✗ **Gjenkjent som en annen type** | `detectWeb` ga en annen elementtype enn testen forventer. |
| ✗ **Ingen elementer** | Translatoren lagret ikke noe, ofte fordi den stoppet med en feil (vises etter tankestreken). |
| ✗ **Resultatet avviker** | Elementet er lagret, men ett eller flere felt er annerledes. |
| **Kunne ikke hente siden: …** | Siden kunne ikke lastes, f.eks. fordi adressen er borte eller nettet er nede. |

Ved avvik viser **Forskjeller** en linje-for-linje-sammenligning slik Scaffold viser den: linjer med − er forventet resultat, linjer med + er resultatet nå. **Bruk det nye resultatet** erstatter det forventede resultatet med resultatet nå. Bruk den når endringen er riktig, f.eks. etter at du har rettet en selektor, eller når nettstedet har endret en tekst.

Merket i seksjonens overskrift viser hvor mange tester som gikk gjennom (f.eks. *2/3*). Endres innstillingene etter en kjøring, vises en melding om at resultatene er utdatert.

I Firefox kan resultatene ikke sammenlignes fordi motoren mangler, men selektorsjekken under vises.

#### Selektorer på testsidene

Etter en kjøring vises en tabell med antall treff for hver selektor på hver testside, nummerert som i testlisten. Tabellen avdekker selektorer som bare virker på siden de ble valgt på.

| Celle | Betydning |
|---|---|
| **0** (rødt) | Selektoren finner ingenting på denne siden. Feltet blir tomt, eller personer, emneord eller vedlegg mangler. |
| **2** eller mer (oransje) | Selektoren brukes for én verdi, men finner flere elementer. Det første brukes; kontroller at det er det riktige. |
| **–** | Selektoren brukes ikke for typen denne siden har (**Gjelder for**). |
| **ugyldig** | Selektoren er ikke en gyldig CSS-selektor. |

Med typeregler viser første rad hvilken regel hver side traff. Etiketter i faktabokser (kilden *Etikett i faktaboks*) vises som `Label: …` og telles som 1 når etiketten har en verdi.

### 5.11 Kode

| Innstilling | Beskrivelse | Standardverdi |
|---|---|---|
| **Generer koden fra innstillingene over** / **Rediger koden** | Om koden lages fra innstillingene, eller redigeres direkte mens innstillingene endrer bare delene de viser. Vises når prosjektet er åpnet fra en fil, eller når du har begynt å redigere koden. Se [Redigere eksisterende translatorer](redigere-eksisterende.md#5-to-måter-å-lagre-på). | Avhenger av hva som ble gjenkjent |
| **Bak inn innstillingene i filen, så den kan åpnes her igjen** | Legger innstillingene i en kommentarblokk i filen. Filen kan da åpnes i utvidelsen på en hvilken som helst maskin og redigeres videre uten tap. Blokken påvirker ikke hvordan Zotero kjører translatoren. Slå av for filer som skal sendes inn til zotero/translators. | På for nye prosjekter |
| **Last ned .js** | Laster ned translatoren med navnet `Navn.js`. Tegn som ikke er tillatt i filnavn (`\ / : * ? " < > \|`), byttes ut med `_`. | – |
| **Kopier** | Kopierer hele filen til utklippstavlen, f.eks. for å lime den inn i Scaffold. | – |
| **Vis kode** / **Skjul kode** | Viser eller skjuler koden. Med *Rediger koden* er dette en editor; ellers vises den ferdige filen, og knappen **Rediger koden** lar deg gå over til å skrive i den. | Skjult |

Inneholder innstillingene regulære uttrykk som ikke er gyldige (i target, URL-mønster, typeregler, *Del på*, oppryddinger eller adressefiltre), vises en oransje advarsel øverst i seksjonen med de aktuelle mønstrene. Filen kan fortsatt lastes ned, men translatoren vil feile i Zotero når den kommer til et ugyldig mønster.

`lastUpdated` i hodet settes til tidspunktet koden ble laget (UTC). Zotero bruker dette feltet til å avgjøre om en translator er nyere enn den som er installert.

Hva hver innstilling gir av kode, er beskrevet i [Referanse for generert kode](generert-kode.md).

### 5.12 Claude Code

Valgfri seksjon der Claude Code på din egen maskin kan forklare, analysere og rette koden. Den krever et lite program ved siden av nettleseren. Oppsett, bruk og hva som sendes, står i [Redigere eksisterende translatorer](redigere-eksisterende.md#7-claude-code).

## 6. Prosjekter og lagring

- Hvert prosjekt lagres i utvidelsens egen lagring i nettleseren (`storage.local`), med translator-ID-en som nøkkel. Endringer lagres automatisk under et halvt sekund etter at du slutter å skrive.
- Prosjektet som sist var åpent, åpnes igjen neste gang panelet åpnes.
- Et prosjekt inneholder innstillingene, testcasene, lagringsmodus og, for åpnede translatorer, koden, koden slik den ble åpnet, og importmeldingen.
- Lagrede prosjekter vises under **☰**, sortert etter sist endret. 🗑 sletter prosjektet fra utvidelsen etter bekreftelse; translatorfiler du har lastet ned eller installert i Zotero, berøres ikke.
- Åpnes en translator med samme ID som et lagret prosjekt, spør utvidelsen om det lagrede prosjektet skal erstattes.
- Lagringen følger nettleserprofilen og synkroniseres ikke mellom maskiner. For å flytte et prosjekt: last ned filen med *Bak inn innstillingene i filen* på, og åpne den med **Åpne… → Fra fil** på den andre maskinen.
- Avinstalleres utvidelsen, slettes de lagrede prosjektene.

## 7. Installere og teste translatoren i Zotero

**Installere som fil**

1. Finn Zoteros datamappe: *Rediger → Innstillinger → Avansert → Filer og mapper → Vis datamappe* (på macOS: *Zotero → Innstillinger*).
2. Legg `.js`-filen i undermappen `translators`.
3. Start Zotero på nytt. Zotero Connector i nettleseren henter translatoren fra Zotero automatisk.

**Teste i Scaffold**

1. Åpne Scaffold i Zotero: *Verktøy → Utvikler → Translator Editor*.
2. Lim inn koden (fra **Kopier**) i en ny translator, eller åpne filen du installerte.
3. Skriv inn adressen til en eksempelside i Scaffolds nettleserfelt, og kjør `detectWeb` og `doWeb` med knappene i verktøylinjen for å se nøyaktig hva Zotero lagrer.
4. Under fanen *Testing* kan testcasene kjøres, oppdateres og nye legges til.
5. Lagre i Scaffold for å installere translatoren.

Endrer du translatoren i Scaffold og vil fortsette i utvidelsen, åpner du den lagrede filen med **Åpne…**. Har filen innbakte innstillinger, varsler utvidelsen om at koden er endret for hånd (se [Redigere eksisterende translatorer](redigere-eksisterende.md#3-hva-som-skjer-når-en-fil-åpnes)).

## 8. Sende inn til zotero/translators

Translatorer som kan være nyttige for andre, kan sendes inn til [zotero/translators](https://github.com/zotero/translators) som pull request. Før innsending:

1. Slå **av** *Bak inn innstillingene i filen*.
2. Kontroller at **Navn** og **Ditt navn** er riktige, og at target ikke er videre enn nødvendig.
3. Legg til minst én testcase for en enkeltside, og én for en listeside hvis det er støttet.
4. Kjør testene med **Kjør alle tester** (eller i Scaffold), og kontroller at alle går gjennom.
5. Følg retningslinjene i zotero/translators (bl.a. `lint` og testkjøring).

Filer fra utvidelsen har lisensblokken (GNU Affero General Public License) og hodet som zotero/translators krever, og er kontrollert mot deres ESLint-oppsett.

## 9. Språk

Panelet finnes på engelsk og norsk bokmål. Velg under **Språk** nederst i panelet. *Samme som nettleseren* er standard og gir norsk når nettleserens språk er norsk (bokmål eller nynorsk), og ellers engelsk. Valget huskes. Beskrivelsen på utvidelsessiden følger alltid nettleseren. Navnene på elementtyper, felt og roller hentes fra Zoteros egne oversettelser. Den genererte koden bruker alltid Zoteros tekniske (engelske) feltnavn.

## 10. Tillatelser og personvern

| Tillatelse | Hvorfor |
|---|---|
| Tilgang til alle nettsider (`<all_urls>`) | Elementvelgeren og forhåndsvisningen må kunne lese siden du står på. Utvidelsen leser bare sider aktivt når panelet er åpent og du arbeider med dem. Tilgangen dekker også testsidene, forespørslene translatoren gjør, Zotero på `127.0.0.1:23119`, GitHub og zotero.org. |
| `storage` | Lagre prosjekter, navnet ditt og språkvalget lokalt. |
| `activeTab`, `scripting` | Starte elementvelgeren i fanen du står på, også i faner som var åpne før utvidelsen ble installert, og lese testsider med *Vent på skript*. |
| `sidePanel` (Edge/Chrome) | Vise panelet ved siden av siden. |

Utvidelsen sender ingen data til andre enn:

- **Zotero på egen maskin** (`127.0.0.1:23119`), bare når du åpner dialogen *Åpne…*. Adressen til siden du står på sendes for å finne translatorer som passer.
- **Claude Code på egen maskin** (`127.0.0.1:23120`), bare hvis du har koblet det til. Claude Code sender spørsmålene videre til Anthropic når du bruker knappene i seksjonen. Se [hva som sendes](redigere-eksisterende.md#hva-som-sendes).
- **GitHub** (`api.github.com` og `raw.githubusercontent.com`), bare når du søker i eller åpner en translator fra zotero/translators.
- **Testsidene og nettstedene translatoren henter fra**, når du kjører tester, og når translatoren selv gjør forespørsler (f.eks. `requestDocument()` for en annen side). Dette er de samme forespørslene Zotero ville gjort.
- **zotero.org** (`www.zotero.org/repo/code/…`), bare når translatoren laster en annen translator som ikke følger med utvidelsen, og Zotero ikke kjører på maskinen. Embedded Metadata og RDF følger med utvidelsen.

Det finnes ingen analyse, sporing eller ekstern lagring.
