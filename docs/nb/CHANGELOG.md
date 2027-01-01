# Endringslogg

[English](../../CHANGELOG.md) · **Norsk**

Alle vesentlige endringer i Zotero Translator Generator dokumenteres her.

Formatet følger [Keep a Changelog](https://keepachangelog.com/no/1.1.0/), og versjonsnumrene følger [semantisk versjonering](https://semver.org/lang/no/) (se [Utviklerveiledning](utvikling.md#12-versjoner-og-utgivelser)).

## [Ikke utgitt]

### Lagt til

- **Et nettsted** med dokumentasjonen på engelsk og norsk, og søk: <https://sstraume97.github.io/Zotero-Translator-Generator/nb/>.

### Endret

- Diagrammene i utviklerveiledningen tegnes nå med Mermaid i stedet for teksttegn, så de får plass på skjermen, også på mobil.

## [0.7.0] – 2026-12-30

Første offentlige utgivelse.

### Lagt til

- **Språkvalg** nederst i panelet: samme som nettleseren, engelsk eller norsk bokmål. Valget gjelder panelet, navnene på elementtyper, felt og roller, og hjelpeteksten i elementvelgeren.
- **Dokumentasjon på engelsk.** Den norske ligger i `docs/nb/`.
- **Ferdige pakker** for Edge, Chrome og Firefox under *Releases* på GitHub. De bygges automatisk når en versjon merkes.
- Maler for saker og pull requests, retningslinjer for bidrag, atferdsregler og sikkerhetsrutiner.
- Lisensteksten og lisensene til medfølgende pakker ligger nå i selve utvidelsen (`LICENSE.txt` og `THIRD-PARTY-LICENSES.txt`).

### Endret

- Eksemplene i feltene på engelsk er ikke lenger norske.
- Dokumentasjonen sier nå at bygging krever Node.js 22.12 eller nyere. Det har byggeverktøyene krevd også før.

## [0.6.0] – 2026-12-30

Redigering av håndskrevne translatorer.

### Lagt til

- **Kodeeditor** i panelet, med fargelegging, søk, angring og markering av syntaksfeil. Forhåndsvisning, tester og nedlasting bruker koden slik den står.
- **Delvis redigering:** en endring i panelet skriver om bare den ene verdien i håndskrevet kode. Alt annet blir stående tegn for tegn, og endringer som ikke kan gjøres trygt, avvises med en forklaring.
- **Egendefinert kode** vises i hver seksjon og er markert i editoren. Felt viser linjen de står på, og vilkåret de settes under.
- **Claude Code** kan forklare, analysere og rette koden, gjennom et lite program på egen maskin (`claude-bridge.mjs`). Forslag vises som en sammenligning og brukes først når du godtar dem.
- **Bredere gjenkjenning:** enkle hjelpefunksjoner, variabler, `match()` med grupper, `slice()`, XPath med CSS-ekvivalent, sammensatt tekst, `JSON.parse` av JSON-LD, flere typer løkker og verdier i `if`-grener.
- [Analyse av zotero/translators](analyse-zotero-translators.md) og testen `tests/corpus.test.ts`, som kjører på hele samlingen.

### Endret

- Modusen *Behold den opprinnelige koden* er erstattet av *Rediger koden*. Lagrede prosjekter gjøres om automatisk. I prosjekter som brukte den gamle modusen, leses innstillingene fra koden på nytt.
- Meldingen ved åpning sier nå at egendefinert kode blir stående, i stedet for å se ut som en feil.
- Logikk i `detectWeb` som ikke blir forstått, meldes nå alltid. Før kunne noe av den falle bort uten varsel.

## [0.5.0] – 2026-09-23

Uttrykkskraft: det som skulle til for å gjenskape translatorene for Regjeringen.no, Stortinget og Lovdata fullt ut.

### Lagt til

- **Maler:** kilden *Sett sammen (mal)* setter sammen flere verdier, f.eks. «Lov {dato} [nr. {nr}] {tittel}». Hver del har egen kilde, reservekilder og oppryddinger; tekst i `[ … ]` utelates når en verdi i den er tom.
- **Slå opp i tabell:** en opprydding som bytter ut koder med navn (`hr` → «Norges Høyesterett»). Tabellen blir en konstant øverst i koden.
- **Skriv ut dato:** «2005-05-20» → «20. mai 2005» eller «May 20, 2005».
- **JSON-LD (schema.org)** som kilde, med forslag til stier fra siden.
- **Bare når …:** et felt settes bare når en verdi på siden passer (eller ikke passer) med et mønster.
- **Personer og emneord fra én verdi** (etikett, metatagg, mal, JSON-LD …) og **opprydding av hvert navn eller emneord**, f.eks. for å fjerne «Dommer» foran navnet.
- **Notater**, med overskrift og linjeskift.
- Selektorsjekken teller også treff i maldeler, betingelser, JSON-LD, personer fra én verdi og notater.
- Eksemplene bruker de nye funksjonene: full lovtittel, domstol fra tabell, dommere, emneord og henvisninger for Lovdata; betinget kort tittel og utvalget som forfatter for Regjeringen.no; sesjon for Stortinget. Lovdata-eksempelet er kontrollert mot lovdata.no.
- Testsiden `lovdata-dom.html` (HR-2021-2580-A) og testene i `tests/features.test.ts`.

### Endret

- Innstillingsformatet er versjon 3. Prosjekter og filer fra tidligere versjoner migreres automatisk.
- Importøren kjenner igjen tabeller, maler, JSON-LD, datoformatering, betingelser, personer og emneord fra én verdi, oppryddinger av navn og notater.

### Rettet

- `detectWeb` får `_doc`/`_url` for parametre som ikke brukes (f.eks. uten betingelser for gjenkjenning), slik zotero/translators' lint krever.
- Et felt eller en maldel der elementet ikke er valgt ennå, ga `text(doc, '')` i koden, som feiler i Zotero. Nå utelates feltet, og en tom maldel gir tom verdi.

## [0.4.0] – 2026-09-23

Forhåndsvisning og testing med Zoteros egen motor.

### Lagt til

- **Zoteros motor:** i Edge og Chrome kjøres translatorfilen med Zoteros egen oversettelsesarkitektur ([zotero/translate](https://github.com/zotero/translate) og [zotero/utilities](https://github.com/zotero/utilities)). Forhåndsvisningen viser dermed det Zotero ville lagret, med felt fra Embedded Metadata, `libraryCatalog`, `shortTitle`, Zoteros egne hjelpefunksjoner og feil som «No title specified for item». Motoren kjører også den opprinnelige koden i «behold koden»-modus, også i håndskrevne translatorer med egne hjelpefunksjoner.
- **Nøyaktige testcaser:** *Legg til denne siden som test* bruker resultatet fra motoren, renset slik Scaffold gjør.
- **Kjør alle tester:** henter hver testside og sammenligner med forventet resultat etter reglene i Zoteros testkjører, med diff og knappen *Bruk det nye resultatet*.
- **Vent på skript** (`defer`) per test: siden lastes i en bakgrunnsfane før translatoren kjøres.
- **Selektorsjekk:** en tabell med antall treff for hver selektor på hver testside.
- Feilsøkingslogg (`Z.debug()`) og varsel når target ikke passer med adressen.
- `npm run update-engine` henter Zoteros motor på nytt; `npm run lint-examples` og en CI-jobb kjører zotero/translators' ESLint-oppsett på eksemplene.

### Endret

- Firefox har ikke sandkassesider for utvidelser og bruker fortsatt den omtrentlige forhåndsvisningen. Motoren er ikke med i Firefox-bygget.
- Forhåndsvisning og testcaser har flyttet til `sidepanel/testing.tsx`; eksempeloppsettene i testene ligger i `tests/exampleSpecs.ts`.

## [0.3.0] – 2026-09-23

Bygd på translatorene for Regjeringen.no, Stortinget og Lovdata, som bruker flere dokumenttyper og flere vedlegg.

### Lagt til

- **Typeregler:** elementtype per side ut fra adressen, et element eller en verdi på siden (f.eks. metataggen `DC.Type`), med standardtype eller «ikke gjenkjent» for sider uten treff.
- **«Gjelder for»:** felt, personer og vedlegg kan begrenses til bestemte typeregler. Feltnavn oversettes automatisk per elementtype (`title` → `nameOfAct` for statutter o.l.).
- **Flere vedlegg:** en liste med rader for PDF, Word, Excel, PowerPoint, EPUB, HTML, andre filer og lenker, med alle/første treff, adressefilter, tittel fra lenketeksten, adresse fra attributt (f.eks. metatagg) og fjerning av duplikater.
- **Nye kilder og valg for felt:** etikett i faktaboks, alle treff slått sammen med skilletegn, ignorerte underelementer, og reservekilder («hvis tom, bruk …»).
- Personer og emneord kan leses fra attributter (f.eks. metatagger), og emneord kan deles på skilletegn.
- Eksempelfiler i `examples/` for Regjeringen.no, Stortinget og Lovdata.
- Dokumentasjon: [Zoteros translatorer: det som støttes](zotero-translatorer.md) og [Støtte og veikart](stotte-og-veikart.md), og oppdatert brukerveiledning, referanse og utviklerveiledning.

### Endret

- Innstillingsformatet er versjon 2. Prosjekter og filer fra 0.1–0.2 migreres automatisk; PDF-lenken blir en vedleggsrad.
- Påfølgende kode med samme typebetingelse samles i én blokk.
- Importøren gjenkjenner typeregler, «Gjelder for»-blokker, vedleggsløkker og de nye kildene, og slår opp variabler der de er deklarert.

### Rettet

- Importøren kunne blande sammen variabler med samme navn i ulike blokker (f.eks. `fileURL` i to vedleggsløkker).
- `getVariant` får ikke parameteren `url` når ingen regel bruker den, slik zotero/translators' lint krever.

## [0.2.0] – 2026-09-23

### Endret

- Utvidelsen er lisensiert under GNU Affero General Public License, versjon 3 eller senere (AGPL-3.0-or-later), samme lisens som Zotero. Alle kildefiler har lisensmerknad.

### Lagt til

- Bunnlinje i sidepanelet med versjonsnummer, opphavsrett, lisens og lenke til kildekoden.
- Advarsel i seksjonen *Kode* når innstillingene inneholder ugyldige regulære uttrykk.
- Dokumentasjon i `docs/`: brukerveiledning, redigering av eksisterende translatorer, referanse for generert kode, feilsøking og utviklerveiledning.
- Denne endringsloggen.

### Rettet

- Et ugyldig regulært uttrykk (f.eks. mens det skrives) kunne få kodeseksjonen i panelet til å krasje.
- Et felt som var mappet to ganger, ga ugyldig kode med Embedded Metadata; nå brukes den første mappingen, som i forhåndsvisningen.
- Importøren tolket `url.indexOf('x') == -1` som «adressen inneholder x»; nå godtas bare sammenligninger som betyr «inneholder».

## [0.1.0] – 2026-09-23

Første versjon.

### Lagt til

- Sidepanel (Edge/Chrome) og sidestolpe (Firefox) for å lage web-translatorer visuelt.
- Elementvelger med robust selektorgenerering, felt- og personmapping, oppryddinger, gjenkjenning av enkelt- og listesider, forhåndsvisning og testcaser.
- Kodegenerering etter malen og konvensjonene i zotero/translators, med valgfri bygging på Embedded Metadata.
- Åpning av eksisterende translatorer fra fil, fra Zotero på maskinen og fra zotero/translators på GitHub, med innbakte innstillinger og modusen «behold den opprinnelige koden».
- Lagring av prosjekter i utvidelsen.

[Ikke utgitt]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/v0.7.0...HEAD
[0.7.0]: https://github.com/sstraume97/Zotero-Translator-Generator/releases/tag/v0.7.0
[0.6.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/8267b36...a091c7e
[0.5.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/5312f45...8267b36
[0.4.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/cdd9ac4...5312f45
[0.3.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/e44de5b...cdd9ac4
[0.2.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/9799fab...e44de5b
[0.1.0]: https://github.com/sstraume97/Zotero-Translator-Generator/tree/9799fab
