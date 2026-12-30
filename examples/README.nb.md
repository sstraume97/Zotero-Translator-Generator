# Eksempler

[English](README.md) · **Norsk**

Translatorer laget med utvidelsen, med innbakte innstillinger. De gjenskaper translatorene for Regjeringen.no, Stortinget og Lovdata og viser funksjonene fra versjon 0.3.0 (typeregler, flere vedlegg, etikettkilder, alle treff, ignorerte elementer og reservekilder) og 0.5.0 (maler, tabeller, datoformatering, betingelser, personer og emneord fra én verdi med opprydding, og notater).

| Fil | Viser |
|---|---|
| `Regjeringen.no (eksempel).js` | Elementtype fra metataggen `DC.Type` (bok, statutt, dokument, ellers nettside); felt per type; emneord fra kommaseparert metatagg; hoved-PDF, alle vedlegg for NOU, Word og EPUB; kort tittel bare når `DC.Title` har undertittel; utvalget som forfatter, hentet med regex fra beskrivelsen |
| `Stortinget (eksempel).js` | Elementtype fra adressen, ellers ikke gjenkjent; referanse og sesjon med tankestrek; emneord fra gjentatte metatagger; PDF fra metatagg og lenker uten duplikater |
| `Lovdata (eksempel).js` | Elementtype fra adressen (lov eller dom); full lovtittel satt sammen med mal, tabell og utskrevet dato; departementet som forfatter fra faktaboksen; sammendrag uten «Sist endret»; historikk fra alle endringsavsnitt. For dommer: domstol fra koden i adressen via tabell, dommere delt og ryddet, stikkord som emneord og henvisningene som notat |

**Bruk:** åpne filen i utvidelsen med **Åpne… → Fra fil**, og arbeid videre med den. Filene har egne translator-ID-er og navn med «(eksempel)», så de erstatter ikke eksisterende translatorer i Zotero.

Hva eksemplene dekker og ikke dekker sammenlignet med de håndskrevne translatorene, står i [Støtte og veikart](../docs/nb/stotte-og-veikart.md#2-tre-eksempler-regjeringenno-stortinget-og-lovdata).

Innstillingene står i `tests/exampleSpecs.ts`, og filene lages fra `tests/examples.test.ts` med `BUILD_EXAMPLES=1 npx vitest run tests/examples.test.ts`.
