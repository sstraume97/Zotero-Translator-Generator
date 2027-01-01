# Dokumentasjon

[English](../README.md) · **Norsk**

Dokumentasjonen for Zotero Translator Generator består av disse delene:

| Dokument | Innhold | Målgruppe |
|---|---|---|
| [Brukerveiledning](brukerveiledning.md) | Installasjon, arbeidsflyt og alle innstillinger i sidepanelet, seksjon for seksjon | Alle som skal lage translatorer |
| [Redigere eksisterende translatorer](redigere-eksisterende.md) | Åpne translatorer fra fil, Zotero og GitHub, hva som gjenkjennes, kodeeditoren, delvis redigering og Claude Code | Alle som skal videreutvikle eller vedlikeholde translatorer |
| [Referanse for generert kode](generert-kode.md) | Hvilken kode hver innstilling gir, filformatet, den innbakte innstillingsblokken og testformatet | De som vil forstå eller tilpasse den genererte koden, eller sende translatorer inn til zotero/translators |
| [Zoteros translatorer: det som støttes](zotero-translatorer.md) | Referanse over Zoteros translatorsystem: typer, filformat, API, hjelpefunksjoner, testcaser, konvensjoner, verktøy og agent-skills | De som vil forstå hva translatorer kan gjøre |
| [Støtte og veikart](stotte-og-veikart.md) | Hva utvidelsen dekker av Zoteros translatorsystem, gjennomgang av translatorene for Regjeringen.no, Stortinget og Lovdata, og hva som skal utvikles videre | Alle som vurderer om utvidelsen passer en oppgave |
| [Analyse av zotero/translators](analyse-zotero-translators.md) | Hvilken logikk de 708 web-translatorene bruker, og hvor mye av den utvidelsen kan lese | De som vil vite hva som gjenkjennes, og hvorfor |
| [Feilsøking og spørsmål](feilsoking.md) | Vanlige problemer og løsninger | Alle |
| [Utviklerveiledning](utvikling.md) | Arkitektur, moduler, meldinger, lagring, tester, bygging og versjonering | De som skal endre selve utvidelsen |
| [Bidra](CONTRIBUTING.md) | Hvordan du melder feil, foreslår endringer og sender inn kode | Alle som vil bidra |
| [Endringslogg](CHANGELOG.md) | Hva som er endret i hver versjon | Alle |

## Begreper

Dokumentasjonen bruker disse begrepene konsekvent:

- **Translator:** en JavaScript-fil som forteller Zotero hvordan metadata hentes fra en bestemt type nettside. Denne utvidelsen lager *web-translatorer* (`translatorType` 4).
- **Element:** en post i Zotero (bok, rapport, tidsskriftartikkel osv.). Brukes også om HTML-elementer på nettsiden; betydningen går frem av sammenhengen.
- **Elementtype:** Zoteros klassifisering av et element, f.eks. `report` (Rapport) eller `journalArticle` (Tidsskriftartikkel).
- **Felt:** en egenskap ved et element, f.eks. `title`, `date` eller `institution`. Hvilke felt som finnes, avhenger av elementtypen.
- **Selektor:** et CSS-uttrykk som peker ut ett eller flere HTML-elementer på siden, f.eks. `h1.publication-title`.
- **Innstillinger (spec):** alt som stilles inn i sidepanelet. Innstillingene lagres som et prosjekt, og koden genereres fra dem.
- **Embedded Metadata (EM):** Zoteros generelle translator som leser standardiserte metatagger (Highwire Press, Dublin Core, OpenGraph, COinS m.m.). En translator kan bygge på EM og bare overstyre enkelte felt.
- **Egendefinert kode:** deler av en translator som ingen innstilling i panelet viser. De blir stående uendret når innstillingene endres.
- **Typeregel:** en regel som bestemmer elementtypen for sider av en bestemt dokumenttype (f.eks. NOU → Bok). Innstillinger kan begrenses til bestemte regler med «Gjelder for».
- **Zoteros motor:** Zoteros egen kode for å kjøre translatorer ([zotero/translate](https://github.com/zotero/translate) med [zotero/utilities](https://github.com/zotero/utilities)). Fra versjon 0.4.0 følger den med utvidelsen og brukes til forhåndsvisning og testkjøring i Edge og Chrome.
- **Scaffold:** Zoteros innebygde translator-editor (*Verktøy → Utvikler → Translator Editor*), brukt til å teste og kjøre testcaser.
