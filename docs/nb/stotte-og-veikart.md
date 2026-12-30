# Støtte og veikart

[English](../support-and-roadmap.md) · **Norsk**

Dette dokumentet viser hvilke deler av Zoteros translatorsystem utvidelsen dekker (versjon 0.7.0), hvordan tre reelle translatorer lar seg gjenskape, og hva som bør utvikles videre. Beskrivelsen av selve Zotero-systemet står i [Zoteros translatorer: det som støttes](zotero-translatorer.md).

**Tegnforklaring:** ✅ støttet · 🟡 delvis støttet · ❌ ikke støttet · 🔒 bevares uendret, men kan ikke redigeres i panelet.

Tabellene viser hva som kan stilles inn i panelet. Alt annet i en web-translator kan skrives i kodeeditoren (0.6.0), og det kjøres i forhåndsvisningen og testene i Edge og Chrome.

## 1. Oversikt over støtten

### Translatortyper

| Zotero | Utvidelsen |
|---|---|
| Web-translatorer | ✅ |
| Import-, eksport- og søketranslatorer | ❌ Kan åpnes (med advarsel) og få oppdatert hode, men ikke lages eller redigeres. Utenfor målet for utvidelsen. |

### Hodet

| Zotero | Utvidelsen |
|---|---|
| `translatorID`, `label`, `creator`, `target`, `priority` | ✅ Redigeres i panelet |
| `lastUpdated` | ✅ Settes automatisk ved hver generering |
| `minVersion`, `maxVersion`, `inRepository`, `browserSupport`, `translatorType` | 🟡 Faste verdier i generert kode; 🔒 ved import |
| `configOptions`, `displayOptions` | 🔒 (brukes bare av import/eksport) |
| Lisensblokk (AGPL) | ✅ |

### Gjenkjenning og listesider

| Zotero | Utvidelsen |
|---|---|
| `target` | ✅ Med kontroll mot siden du står på |
| `detectWeb` med URL-betingelse og/eller element som må finnes | ✅ |
| Ulik elementtype per side | ✅ Typeregler (0.3.0): URL, element eller verdi på siden, med standardtype eller «ikke gjenkjent» |
| `'multiple'`, `getSearchResults`, `Zotero.selectItems`, `requestDocument` | ✅ Treff-lenker med fast selektor |
| Listesider der treffene ikke er lenker, eller der ID-er må hentes fra et API | ❌ |
| `Zotero.monitorDOMChanges` (sider som bygges med JavaScript) | ❌ |
| Andre gjenkjenningsbetingelser (f.eks. tekst i et element) | 🟡 Mulig via typeregel av typen «verdi passer med», ikke i den generelle gjenkjenningen |

### Felt

| Zotero | Utvidelsen |
|---|---|
| Alle elementtyper og felt i Zoteros skjema | ✅ Med norske og engelske navn |
| Basisfelt og typespesifikke felt (`publisher` ↔ `institution`) | ✅ Oversettes automatisk per type |
| Tekst eller attributt fra et element | ✅ `href`/`src` gjøres til fullstendige adresser |
| Metatagger | ✅ |
| Verdi ved etikett i faktaboks (`dt`/`dd`, `th`/`td`, «Dato: …») | ✅ (0.3.0) |
| Alle treff slått sammen med skilletegn | ✅ (0.3.0) |
| Fjerne underelementer før teksten leses | ✅ (0.3.0) |
| Reservekilder («hvis tom, bruk …») | ✅ (0.3.0) |
| Faste verdier, sidens adresse | ✅ |
| Felt bare for bestemte dokumenttyper | ✅ (0.3.0) |
| Oppryddinger: regex, erstatt, dato, DOI, ISBN, ISSN, Title Case, prefiks, suffiks | ✅ |
| `text(doc, sel, index)` (n-te treff) | 🟡 Via selektor med `:nth-of-type`, ikke via indeks |
| Sette sammen flere verdier i ett felt («Lov {dato} nr. {nr} {tittel}») | ✅ Mal med valgfrie deler (0.5.0) |
| Oversettelsestabell (kode → navn, f.eks. `hr` → «Norges Høyesterett») | ✅ *Slå opp i tabell* (0.5.0) |
| Datoformatering (ISO → «20. mai 2005») | ✅ *Skriv ut dato*, norsk og engelsk (0.5.0) |
| Betingelser på verdier innenfor en type (sett felt bare hvis …) | ✅ *Bare når …* (0.5.0) |
| JSON-LD som direkte kilde | ✅ Sti med `@graph` og lister (0.5.0) |
| XPath | 🟡 Leses når uttrykket har en nøyaktig CSS-ekvivalent (0.6.0); frarådes av Zotero |
| Verdier fra API (`requestJSON`) eller eksportformater (RIS/BibTeX) | ❌ |
| `extra` med `Nøkkel: verdi`-linjer | 🟡 Som vanlig tekstfelt med prefiks |

### Personer, emneord, notater

| Zotero | Utvidelsen |
|---|---|
| Personer fra elementer, med rolle | ✅ |
| Fra attributt/metatagg | ✅ (0.3.0) |
| Deling av én tekst på skilletegn | ✅ |
| «Fornavn Etternavn», «Etternavn, Fornavn», organisasjon (`fieldMode: 1`) | ✅ |
| Personer bare for bestemte dokumenttyper | ✅ (0.3.0) |
| Personer fra etikett, fra regex i en annen tekst, eller med opprydding (fjerne titler som «Tingrettsdommer») | ✅ *Hentes fra: Én verdi* og *Opprydding av hvert navn* (0.5.0) |
| Emneord fra elementer eller attributter, med deling | ✅ (0.3.0: attributt og deling) |
| Emneord fra én verdi og opprydding av emneord | ✅ (0.5.0) |
| Notater (`item.notes`) | ✅ Tekst med overskrift og linjeskift (0.5.0); notater med annen HTML-struktur: ❌ |
| `seeAlso` | ❌ |

### Vedlegg

| Zotero | Utvidelsen |
|---|---|
| Øyeblikksbilde med `document: doc` | ✅ |
| Flere filer, alle eller første treff, adressefilter, filtyper (PDF, Word, Excel, PowerPoint, EPUB, HTML, annen), titler fra lenketekst, fjerning av duplikater | ✅ (0.3.0) |
| Bare lenke (`snapshot: false`) | ✅ (0.3.0) |
| Adresse fra metatagg eller annet attributt, relativ adresse | ✅ (0.3.0) |
| Vedlegg per dokumenttype | ✅ (0.3.0) |
| Egen tittel på øyeblikksbildet | ❌ (konvensjonen er «Snapshot») |
| `proxy: false`, egendefinert MIME-type | ❌ |

### Andre translatorer og HTTP

| Zotero | Utvidelsen |
|---|---|
| Embedded Metadata som grunnlag, med overstyring i `itemDone` | ✅ Og vist i forhåndsvisningen (0.4.0, Edge/Chrome) |
| DOI-oppslag, RIS/BibTeX-import, andre translatorer | ❌ Lages ikke; kjøres i forhåndsvisningen når en åpnet translator bruker dem (0.4.0) |
| `request*` mot API | ❌ |

### Testcaser og kvalitet

| Zotero | Utvidelsen |
|---|---|
| Kjøre translatoren som Zotero gjør (forhåndsvisning) | ✅ Zoteros motor (zotero/translate) i Edge/Chrome (0.4.0); 🟡 omtrentlig i Firefox |
| Web-testcaser for enkeltsider og listesider | ✅ Laget fra forhåndsvisningen |
| Nøyaktig forventet resultat (som Scaffold/`create-test`) | ✅ Resultatet fra motoren, renset med Zoteros `sanitizeItem` (0.4.0, Edge/Chrome) |
| `defer` | ✅ *Vent på skript*: siden lastes i en bakgrunnsfane (0.4.0) |
| Kjøre testene, med diff og oppdatering | ✅ *Kjør alle tester*, med Zoteros egen sammenligning (0.4.0, Edge/Chrome) |
| Kontrollere selektorer på alle testsider | ✅ Selektortabellen (0.4.0) |
| Generert kode som går gjennom zotero/translators' ESLint-oppsett | ✅ Eksemplene kontrolleres i CI (0.4.0) |

### Redigering av eksisterende translatorer

| Zotero | Utvidelsen |
|---|---|
| Åpne fra fil, fra Zotero på maskinen, fra GitHub | ✅ |
| Nøyaktig gjenåpning av egne filer | ✅ Innbakte innstillinger, migrert fra eldre formater |
| Gjenkjenne generert kode uten innbakte innstillinger | ✅ Inkludert typeregler og vedleggsløkker |
| Gjenkjenne håndskrevne translatorer | 🟡 Vanlige mønstre, også gjennom variabler og enkle hjelpefunksjoner (0.6.0). Se [analysen](analyse-zotero-translators.md) |
| Endre delene som gjenkjennes, uten å røre resten | ✅ (0.6.0) |
| Redigere koden, med syntakskontroll | ✅ (0.6.0) |
| Forklare, analysere og rette kode | ✅ Med Claude Code på egen maskin (0.6.0) |
| Forhåndsvisning og testkjøring av den opprinnelige koden | ✅ Med Zoteros motor, også med hjelpefunksjoner (0.4.0, Edge/Chrome) |

## 2. Tre eksempler: Regjeringen.no, Stortinget og Lovdata

Translatorene Regjeringen.no, Stortinget og Lovdata (Sondre Bogen-Straume, 2026) er skrevet for hånd og bruker flere dokumenttyper og flere vedlegg. De var utgangspunktet for 0.3.0 (flere typer og vedlegg) og 0.5.0 (maler, tabeller, personer med opprydding, notater). Oppsett som gjenskaper dem, ligger i [`examples/`](../../examples/) og kan åpnes i utvidelsen. De er testet mot testsider med samme struktur og mot de ekte nettstedene (september 2026).

### Regjeringen.no

| Del av translatoren | Utvidelsen (0.5.0) |
|---|---|
| Elementtype fra `DC.Type` via tabell (NOU/proposisjon/melding → bok, rundskriv o.l. → statutt, veiledning o.l. → dokument, ellers nettside) | ✅ Fem typeregler med «verdi passer med» og standardtype Nettside |
| Reserveklassifisering fra adresse og `h1` | ✅ Mulig med flere regler (URL eller verdi fra `h1`) |
| Tittel fra `DC.Title` med « - » erstattet, reserve `og:title` | ✅ |
| `shortTitle`, `series`, `seriesNumber` bare for bestemte typer | ✅ `shortTitle` bare når `DC.Title` har undertittel, med *Bare når …* (0.5.0) |
| `code`/`type` fra `DC.Type` | ✅ |
| `publisher` fra `DC.Creator`, men ikke verdien «regjeringen.no» | ✅ Opprydding som fjerner verdien |
| Departementet som institusjonell forfatter for statutter | ✅ |
| Utvalgets navn hentet med regex fra beskrivelsen som forfatter | ✅ Person fra én verdi med *Hent ut (regex)* (0.5.0) |
| Emneord fra kommaseparert `DC.Subject` | ✅ |
| Første PDF, alle vedlegg for NOU, første Word og EPUB, titler fra lenketekst | ✅ 11 filer på NOU 2026: 6, som i translatorens testcase |
| Øyeblikksbilde med tittelen «Regjeringen.no – nettside» | 🟡 Øyeblikksbildet lagres som «Snapshot» |

### Stortinget

| Del av translatoren | Utvidelsen (0.5.0) |
|---|---|
| Type fra adressen (innstilling/lovanmerkning → lovforslag, lovvedtak → statutt), ellers ikke gjenkjent | ✅ |
| Referanse «Innst. 452 S (2025–2026)» fra `TITLE` med tankestrek | ✅ Erstatt-opprydding |
| Sesjon fra `MA.Session` når `TITLE` mangler den | ✅ Mulig med mal eller reservekilde (0.5.0); eksempelet henter `session` fra `TITLE` |
| `legislativeBody` avhengig av Stortinget/Odelstinget | ✅ Med egne regler |
| `url` fra `DC.Identifier`, reserve sidens adresse | ✅ |
| Komité som institusjonell forfatter, emneord fra gjentatte `DC.Subject` | ✅ |
| Hoved-PDF fra `MA.Pdf-url` og øvrige PDF-er uten duplikater | ✅ (merk: `MA.Pdf-url` finnes ikke lenger på stortinget.no; PDF-en fanges av lenkeregelen) |
| Tittel «Vedlegg (PDF)» når adressen inneholder «-vedlegg» | ✅ Egen vedleggsrad med filter |
| Tilhørende sak fra boksen under overskriften «Tilhører sak» til `extra` | 🟡 Mulig med etikett dersom strukturen passer, ellers ❌ |

### Lovdata

| Del av translatoren | Utvidelsen (0.5.0) |
|---|---|
| Type fra adressen (lov/forskrift → statutt, avgjørelse → sak, ellers nettside) | ✅ |
| Verdier fra faktaboksen (`Dato`, `Korttittel`, `Departement`) | ✅ Etikettkilde, også departementet som forfatter (0.5.0) |
| Tittel fra `og:title`, reserve `<title>` uten « - Lovdata» | ✅ (`og:title` finnes ikke lenger på lovdata.no) |
| Full lovtittel «Lov 20. mai 2005 nr. 28 om straff (straffeloven)» | ✅ Mal, tabell og *Skriv ut dato* (0.5.0); gir samme tittel på lovdata.no |
| Sammendrag uten «Sist endret» og «Les mer» | ✅ Ignorer elementer |
| Historikk fra alle endringsavsnitt i `extra` | ✅ Alle treff + prefiks |
| Domstol fra kode i adressen via tabell | ✅ *Slå opp i tabell* (0.5.0) |
| Saksnummer fra adressen | ✅ Sidens URL + regex |
| Emneord fra tekst før første lenke, delt på punktum | ✅ Én verdi med *Ignorer elementer* `a` (0.5.0) |
| Parter som institusjonell `counsel` | ✅ |
| Dommere fra fritekst med titler | ✅ *Del på* komma og «og», og *Opprydding av hvert navn* (0.5.0). Gir fem riktige navn for HR-2021-2580-A, der den håndskrevne `parseJudges` gir ett. |
| Henvisninger som notat | ✅ Notat med én henvisning per linje (0.5.0) |

**Samlet (0.5.0):** Alle tre translatorene kan i praksis gjenskapes med utvidelsen. Det som gjenstår, er smådetaljer: egen tittel på øyeblikksbildet (Regjeringen.no) og «Tilhørende sak» fra en boks uten fast struktur (Stortinget). Eksempelet for Lovdata er kontrollert mot lovdata.no med Zoteros motor, for straffeloven og for HR-2021-2580-A.

**Om de håndskrevne filene:** Alle tre redigeres som kode fordi de bestemmer elementtypen i kode og bruker egne hjelpefunksjoner. Fra 0.6.0 følges enkle hjelpefunksjoner som `getMeta()`, så felt som bruker dem, kan endres i panelet. Den håndskrevne Stortinget-translatoren viser ni felt og komiteen som forfatter; resten, som referansen og vedleggene, er egendefinert kode.

**Testkjøring (0.4.0).** Fra 0.4.0 kjøres de håndskrevne filene i forhåndsvisningen og testene med Zoteros motor. Testene deres ble kjørt mot de ekte nettstedene 23. september 2026:

| Translator | Resultat |
|---|---|
| Regjeringen.no (NOU 2026: 6, Prop. 108 L) | ✅ Begge testene går gjennom |
| Stortinget (innstilling, lovvedtak) | ✗ Resultatet avviker i én vedleggstittel: testen forventer «Fulltekst (PDF)», translatoren gir nå «PDF». PDF-en blir funnet. |
| Lovdata (straffeloven) | ✗ Resultatet avviker i sammendraget: lovdata.no har lagt til et komma («… trådte i kraft, var …») |

Avvikene skyldes endringer på nettstedene og kan godtas med **Bruk det nye resultatet**.

## 3. Veikart

Prioriteringen bygger på hva eksemplene over mangler, og på hva som gir mest kvalitet for translatorer som skal sendes inn til zotero/translators.

### 0.4.0: Nøyaktighet og testing (utgitt)

| Tiltak | Status |
|---|---|
| Kjøre translatoren med Zoteros egen motor ([zotero/translate](https://github.com/zotero/translate) og [zotero/utilities](https://github.com/zotero/utilities)) i forhåndsvisningen | ✅ I Edge og Chrome, i en sandkasseside. Firefox har ikke sandkassesider og bruker fortsatt den omtrentlige forhåndsvisningen. |
| Testcaser med nøyaktig resultat | ✅ |
| «Kjør alle tester» i panelet | ✅ Med Zoteros sammenligning, diff og *Bruk det nye resultatet*, og `defer` via bakgrunnsfane |
| Robusthetssjekk: antall treff for hver selektor på alle testsidene | ✅ Selektortabellen etter testkjøring |
| Lint i CI mot zotero/translators' ESLint-oppsett for eksemplene | ✅ Jobben `lint-examples` og `npm run lint-examples` |

### 0.5.0: Uttrykkskraft (utgitt)

| Tiltak | Status |
|---|---|
| Sette sammen verdier med mal | ✅ `{navn}` og valgfrie deler i `[ … ]`; hver del med egen kilde og opprydding |
| Oversettelsestabell som opprydding | ✅ *Slå opp i tabell*, med tabellen som konstant øverst i koden |
| Datoformatering (norsk/engelsk) | ✅ *Skriv ut dato* |
| Oppryddinger og regex-kilder for personer og emneord | ✅ *Opprydding av hvert navn* og *Hentes fra: Én verdi* |
| Personer fra etikett | ✅ Via *Én verdi* |
| Notater fra element eller etikett | ✅ Seksjonen *Notater* |
| Betingede felt (bare hvis verdi passer med) | ✅ *Bare når …* |
| JSON-LD (schema.org) som kilde | ✅ Med forslag til stier fra siden |

### 0.6.0: Redigering av håndskrevne translatorer (utgitt)

| Tiltak | Status |
|---|---|
| Bredere gjenkjenning, bygd på en [analyse av zotero/translators](analyse-zotero-translators.md) | ✅ Felt i samlingen: 975 → 1503 |
| Gjenkjenne enkle hjelpefunksjoner ved å følge funksjonskallet | ✅ |
| Delvis redigering: panelet endrer bare det det forstår | ✅ |
| Egendefinert kode vises og kan redigeres i panelet | ✅ Kodeeditor, og liste i hver seksjon |
| Claude Code forklarer, analyserer og retter kode | ✅ Gjennom et lite program på egen maskin |

### 0.7.0: Offentlig utgivelse (utgitt)

| Tiltak | Status |
|---|---|
| Panelet og dokumentasjonen på engelsk og norsk, med språkvalg | ✅ |
| Ferdige pakker under Releases, bygd automatisk | ✅ |

### Neste

Analysen peker på disse som de vanligste gjenstående hindrene:

- Flere vilkår og flere elementtyper i `detectWeb` (571 av 708 filer).
- Personer og vedlegg lagt til av egne hjelpefunksjoner.
- `switch` og `if`-kjeder som velger elementtype, vist som typeregler.

### Senere

- Kilder fra API (`requestJSON`) med hjelp fra nettverksfangst, i tråd med skillen `capture-api`.
- Import fra eksportformater på siden (RIS/BibTeX-lenke) og DOI-oppslag.
- `Zotero.monitorDOMChanges` for sider som bygges med JavaScript.
- Zoteros motor i Firefox, f.eks. i en egen fane med sidens innhold eller i Zotero desktop via connector-serveren.
- Eksport klar for pull request til zotero/translators (uten innstillingsblokk, med sjekkliste etter `verify-translator`).
- Publisering i Chrome Web Store, Microsoft Edge Add-ons og addons.mozilla.org (se [Utviklerveiledning](utvikling.md#nettleserbutikkene)).
- Synkronisering av prosjekter mellom maskiner.
