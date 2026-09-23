# Endringslogg

Alle vesentlige endringer i Zotero Translator Generator dokumenteres her.

Formatet følger [Keep a Changelog](https://keepachangelog.com/no/1.1.0/), og versjonsnumrene følger [semantisk versjonering](https://semver.org/lang/no/) (se [Utviklerveiledning](docs/utvikling.md#12-versjoner-og-utgivelser)).

## [Ikke utgitt]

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

[Ikke utgitt]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/sstraume97/Zotero-Translator-Generator/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/sstraume97/Zotero-Translator-Generator/releases/tag/v0.1.0
