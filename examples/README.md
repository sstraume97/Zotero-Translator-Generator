# Eksempler

Translatorer laget med utvidelsen, med innbakte innstillinger. De gjenskaper translatorene for Regjeringen.no, Stortinget og Lovdata og viser funksjonene i versjon 0.3.0: typeregler, flere vedlegg, etikettkilder, alle treff, ignorerte elementer og reservekilder.

| Fil | Viser |
|---|---|
| `Regjeringen.no (eksempel).js` | Elementtype fra metataggen `DC.Type` (bok, statutt, dokument, ellers nettside); felt per type; emneord fra kommaseparert metatagg; hoved-PDF, alle vedlegg for NOU, Word og EPUB |
| `Stortinget (eksempel).js` | Elementtype fra adressen, ellers ikke gjenkjent; referanse med tankestrek; emneord fra gjentatte metatagger; PDF fra metatagg og lenker uten duplikater |
| `Lovdata (eksempel).js` | Elementtype fra adressen; verdier fra faktaboksen via etiketter; sammendrag uten «Sist endret»; historikk fra alle endringsavsnitt; tittel med reserve fra `<title>` |

**Bruk:** åpne filen i utvidelsen med **Åpne… → Fra fil**, og arbeid videre med den. Filene har egne translator-ID-er og navn med «(eksempel)», så de erstatter ikke eksisterende translatorer i Zotero.

Hva eksemplene dekker og ikke dekker sammenlignet med de håndskrevne translatorene, står i [Støtte og veikart](../docs/stotte-og-veikart.md#2-tre-eksempler-regjeringenno-stortinget-og-lovdata).

Filene lages fra `tests/examples.test.ts` med `BUILD_EXAMPLES=1 npx vitest run tests/examples.test.ts`.
