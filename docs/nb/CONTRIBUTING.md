# Bidra

[English](../../CONTRIBUTING.md) · **Norsk**

Feilmeldinger, forslag og kode er velkomne. Du kan skrive på norsk eller engelsk. Alle som deltar, følger [atferdsreglene](../../CODE_OF_CONDUCT.md) (på engelsk).

## Melde feil og foreslå endringer

1. Se i [Feilsøking](feilsoking.md), og søk i [sakene som finnes](https://github.com/sstraume97/Zotero-Translator-Generator/issues?q=is%3Aissue).
2. Velg skjemaet som passer, under [New issue](https://github.com/sstraume97/Zotero-Translator-Generator/issues/new/choose):
   - **Bug report:** noe i utvidelsen virker ikke.
   - **Website or translator problem:** en side kan ikke settes opp, eller en eksisterende translator leses ikke riktig.
   - **Feature request:** noe nytt.

Sikkerhetsproblemer meldes [privat](../../SECURITY.md#sikkerhet). Feil i translatorer som følger med Zotero, hører hjemme i [zotero/translators](https://github.com/zotero/translators/issues).

## Endre koden

Åpne en sak først hvis endringen er stor, så vi er enige om løsningen før du bruker tid på den.

Du trenger [Node.js](https://nodejs.org/) 22.12 eller nyere.

```bash
git clone https://github.com/<brukernavnet ditt>/Zotero-Translator-Generator.git
cd Zotero-Translator-Generator
npm install
npm run dev
```

[Utviklerveiledningen](utvikling.md) beskriver hvordan utvidelsen er bygd opp, og har [oppskrifter](utvikling.md#13-oppskrifter-for-vanlige-endringer) for vanlige endringer, f.eks. en ny opprydding eller en ny kilde.

Før du åpner en pull request:

- Kjør typesjekken og testene:

  ```bash
  npm run compile && npm test
  ```

- Prøv endringen i en nettleser. Påvirker den forhåndsvisningen eller testene, bruker du Edge eller Chrome, fordi Zoteros motor ikke kjører i Firefox.
- Legg til tester for ny eller endret oppførsel. Endrer du den genererte koden, må `evaluate.ts` og `importer.ts` følge med, og filene i `examples/` lages på nytt.
- Legg tekster til brukeren i `src/lib/i18n.ts`, på både engelsk og norsk.
- Oppdater dokumentasjonen i `docs/` og `docs/nb/`.
- Før endringen opp under *Unreleased* i `CHANGELOG.md` og *Ikke utgitt* i `docs/nb/CHANGELOG.md`.
- Nye kildefiler starter med samme lisensmerknad som de andre filene.

Hold hver pull request til én ting. CI kjører typesjekken, testene, byggene og zotero/translators' lint på eksemplene.

## Lisens

Prosjektet er lisensiert under [AGPL-3.0-or-later](../../LICENSE), og bidrag tas imot under samme lisens. Du beholder opphavsretten til det du skriver. Send bare inn kode du har rett til å sende inn, og si fra hvis du har brukt KI-verktøy til vesentlige deler.
