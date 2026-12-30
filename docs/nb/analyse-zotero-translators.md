# Analyse av zotero/translators

[English](../analysis-of-zotero-translators.md) · **Norsk**

Hvilken logikk bruker håndskrevne translatorer, og hva bør utvidelsen kunne lese? Dette dokumentet oppsummerer en gjennomgang av alle web-translatorene i [zotero/translators](https://github.com/zotero/translators) (commit `7c0e263`, 25. desember 2026), gjort før arbeidet med 0.6.0. Funnene avgjorde hvilke mønstre importøren ble utvidet med.

## Materialet

Samlingen har 708 translatorer som kan brukes på nettsider. Alle lot seg tolke som JavaScript. 698 er rene web-translatorer; de øvrige kombinerer web med søk eller eksport.

## Hva translatorene bruker

| Teknikk | Antall filer |
|---|---|
| `Zotero.selectItems` (listesider) | 639 |
| `getSearchResults` | 483 |
| `text()` / `attr()` | 463 |
| `processDocuments` | 440 |
| `querySelector` / `querySelectorAll` | 412 |
| `.match(…)` | 382 |
| XPath | 371 |
| `new Zotero.Item(…)` | 352 |
| `item.itemType = …` | 221 |
| Embedded Metadata | 189 |
| `ZU.strToISO` | 168 |
| `ZU.doGet` / `ZU.doPost` | 160 |
| `async function doWeb` | 156 |
| `requestText` / `requestJSON` / `requestDocument` | 146 |
| `JSON.parse` | 111 |
| `switch` | 91 |
| RIS | 83 |
| `Zotero.monitorDOMChanges` | 61 |
| JSON-LD | 58 |
| Annet variabelnavn enn `item` | 42 |
| BibTeX | 40 |
| DOI-/søketranslator | 21 |

En fil kan bruke flere teknikker.

## Hva det betydde for utvidelsen

De fleste translatorene blander verdier som leses rett fra siden, med logikk ingen innstilling kan vise. Å kreve at *hele* filen gjenkjennes, ville derfor hjulpet få. To grep ga mest:

1. **Delvis redigering.** Panelet endrer bare delene det forstår, og resten blir stående som egendefinert kode.
2. **Bredere gjenkjenning** av det som går igjen: verdier via variabler og enkle hjelpefunksjoner, `match()` lagret i en variabel, `ZU.xpath`/`ZU.xpathText` med en nøyaktig CSS-ekvivalent, tekst satt sammen av flere deler, `JSON.parse` av JSON-LD, løkker med indeks og `forEach`, og verdier som settes i `if`-grener (betingelsen vises ved feltet).

| Resultat for de 708 filene | 0.5.0 | 0.6.0 |
|---|---|---|
| Fullstendig gjenkjent | 3 | 12 |
| Med minst ett felt, en person eller et vedlegg | 410 | 466 |
| Felt | 975 | 1503 |
| Personrader | 41 | 75 |
| Vedleggsrader | 40 | 48 |
| Med minst én del som kan endres fra panelet | – | 631 |
| Der panelet trygt kan legge til nye felt | – | 577 |

Ved 3028 felttilordninger er verdien fortsatt egendefinert kode.

## Hva som fortsatt må gjøres i kode

| Årsak | Antall filer |
|---|---|
| Gjenkjenningslogikk (`detectWeb`) med flere vilkår | 571 |
| Feltverdier fra API-svar, beregninger o.l. | 529 |
| Personlogikk | 329 |
| HTTP-forespørsler | 312 |
| Egne hjelpefunksjoner | 309 |
| XPath uten CSS-ekvivalent, eller brukt på annet enn en verdi | 288 |
| Vedleggslogikk | 248 |
| Flere elementtyper | 245 |
| Innstillinger under vilkår | 207 |
| Import- og søketranslatorer | 207 |

Disse delene kan redigeres i [kodeeditoren](redigere-eksisterende.md#5-to-måter-å-lagre-på) og forklares eller rettes med [Claude Code](redigere-eksisterende.md#7-claude-code).

## Kontroll

`tests/corpus.test.ts` kjører importøren og den delvise redigeringen på alle filene:

- Ingen av filene gir unntak.
- En endring som ikke endrer noe, gir nøyaktig den samme koden, tegn for tegn.
- 1589 prøveendringer ble gjort i koden og lest tilbake. 1588 ga nøyaktig innstillingen som ble satt inn. Det siste tilfellet (`Habr.js`, et felt som settes i begge grenene av en `if … else`) gir gyldig kode, men leses tilbake litt annerledes.

Testen kontrollerer koden, ikke hva translatorene lagrer på de ekte nettstedene. Den krever en klone av samlingen:

```bash
git clone --depth 1 https://github.com/zotero/translators ../translators
ZOTERO_TRANSLATORS=../translators npx vitest run tests/corpus.test.ts
```

Med `CORPUS_REPORT=<fil>` skrives tallene over til en JSON-fil.
