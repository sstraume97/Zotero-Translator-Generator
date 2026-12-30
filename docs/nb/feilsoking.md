# Feilsøking og spørsmål

[English](../troubleshooting.md) · **Norsk**

## Panelet og siden

### Panelet er på feil språk

Velg språk nederst i panelet. Se [Språk](brukerveiledning.md#9-språk).

### «Utvidelsen kan ikke lese denne siden»

Nettleseren tillater ikke utvidelser å lese enkelte sider: nettleserens egne sider (`edge://`, `chrome://`, `about:`), utvidelsesbutikkene (Chrome Web Store, Microsoft Edge Add-ons, addons.mozilla.org), den innebygde PDF-visningen og sider med `file://`-adresser (med mindre det er tillatt i utvidelsens innstillinger). Gå til en vanlig nettside.

I **Firefox** vises meldingen også første gang, fordi tilgang til nettsider må gis eksplisitt. Klikk **Gi tilgang til nettsider**.

### Utvidelsen virker ikke etter en oppdatering

Nettleseren leser ikke inn et nytt bygg av en utpakket utvidelse av seg selv. Gamle og nye filer kan da blandes, og panelet kan miste kontakten med siden. Gjør dette i rekkefølge:

1. Kontroller at den nye pakken er pakket ut i samme mappe som den gamle, eller at bygget er ferdig og uten feil (`npm run build:edge` eller tilsvarende).
2. Åpne `edge://extensions` (eller `chrome://extensions`) og klikk **Last inn på nytt** (↻) på Zotero Translator Generator. Står det en rød **Feil**-knapp, klikk på den og noter meldingen.
3. Kontroller at versjonsnummeret på utvidelsessiden stemmer med den nyeste versjonen i [endringsloggen](CHANGELOG.md). Er det feil versjon, peker utvidelsen på en annen mappe enn den du oppdaterte.
4. Lukk sidepanelet og åpne det på nytt.
5. Last inn nettsiden du arbeider med på nytt (F5).

Versjonsnummeret vises også nederst i panelet. Står det fortsatt en eldre versjon der etter punkt 2–4, er den nye versjonen ikke lastet inn.

I **Firefox** må en midlertidig utvidelse lastes inn på nytt fra `about:debugging` etter hver oppdatering.

### Panelet viser ikke siden jeg står på

Panelet følger den aktive fanen i samme vindu og oppdateres når du bytter fane eller når en side er ferdig lastet. Har siden endret seg uten ny sidelasting (enkelte nettsteder bytter innhold med JavaScript), kan du laste siden på nytt (F5).

### Faner som var åpne før utvidelsen ble installert eller oppdatert

Utvidelsen legger seg inn i slike faner første gang panelet brukes på dem. Oppstår det likevel feil, last siden på nytt.

### Elementvelgeren starter ikke, eller klikk velger ikke noe

- Kontroller at siden ikke er en av sidene nevnt over.
- Klikk på selve nettsiden én gang først, slik at den har fokus, og prøv igjen.
- Enkelte elementer ligger under usynlige lag (f.eks. et gjennomsiktig overlegg). Pek på et element i nærheten og bruk **↑** for å gå til foreldreelementet, eller **↓** for første underelement.
- Innhold i `<iframe>` (innebygde rammer fra et annet nettsted) kan ikke velges. Åpne rammens adresse direkte i en egen fane.

## Selektorer og verdier

### «0 treff» i rødt

Selektoren finnes ikke på siden du står på. Mulige årsaker:

- Du står på en annen type side enn den selektoren ble laget for (f.eks. en listeside).
- Nettstedet har endret HTML-en. Velg elementet på nytt med ⌖.
- Selektoren inneholder en klasse eller posisjon som varierer mellom sider. Velg elementet på nytt på en annen side og se om selektoren blir den samme, eller velg et av *Alternativene*.

### Selektoren virker på én side, men ikke på andre

Test alltid på flere eksempelsider. Er selektoren lang eller inneholder `:nth-of-type`, er den ofte for spesifikk. Prøv å redigere den for hånd til et kortere uttrykk med en stabil klasse eller et attributt, og kontroller antall treff. Legg gjerne til flere sider som testcaser.

### Verdien inneholder for mye tekst

Elementet inneholder mer enn verdien (f.eks. «Publisert: 12. mars 2024»). Velg et mer presist element med **↓**, eller legg til *Hent ut (regex)* eller *Erstatt (regex)*. *Dato → ISO* finner som regel datoen selv om det står annen tekst rundt den.

### Datoen blir ikke gjort om til ISO

I Edge og Chrome viser forhåndsvisningen hva Zoteros egen `ZU.strToISO` gir. Står datoen uendret der, forstår heller ikke Zotero formatet. Bruk da *Hent ut (regex)* før *Dato → ISO* for å skille ut datoen, eller *Erstatt (regex)* for å skrive den om. Den omtrentlige forhåndsvisningen i Firefox forstår vanlige norske og engelske formater (`12.03.2024`, `12. mars 2024`, `March 12, 2024`, `2024-03-12`, `mars 2024`, `2024`), men færre enn Zotero.

### Navnene deles feil

- Står navnene som «Etternavn, Fornavn», velg dette navneformatet.
- Står flere navn i samme element, bruk *Del på (regex)*. Pass på at skilletegnet ikke også brukes inni navnene; kommaet i «Hansen, Per» kan ikke både skille personer og etternavn fra fornavn. Del da på noe annet (f.eks. `;`), eller velg hvert navn som eget element.
- Institusjoner bør bruke *Organisasjon / ett felt*.

### «Disse regulære uttrykkene er ugyldige …»

Et av mønstrene i target, URL-mønsteret, *Del på* eller en opprydding kan ikke tolkes som regulært uttrykk, ofte fordi en parentes eller hakeparentes mangler (`IS-(\d+` i stedet for `IS-(\d+)`). Mønstrene listes i advarselen under *Kode*. Rett dem før du laster ned translatoren. Tegn med spesiell betydning (`. * + ? ( ) [ ] { } | ^ $ \`) må escapes med `\` når de skal matches bokstavelig.

### Siden får feil elementtype

Med typeregler gjelder den første regelen som passer. Kontroller i *Elementtype og grunnlag* hvilken regel som har merket *passer med denne siden*, og flytt mer spesifikke regler over mer generelle med ↑. Husk at *Verdi passer med* tester hele verdien når mønsteret har `^` og `$`: `^nou$` passer med «NOU», men ikke med «NOU 2026: 6». Er det ingen regel som passer, får siden standardtypen (eller gjenkjennes ikke, avhengig av innstillingen).

### Et felt er nedtonet og viser «Gjelder ikke for typen til denne siden»

Feltet er begrenset til andre typeregler under **Gjelder for**. Det er riktig oppførsel; gå til en side av en av disse typene for å kontrollere verdien, eller velg *alle typer*.

### Et vedlegg mangler

- Kontroller at adressefilteret passer med adressen. Filteret `\.pdf$` treffer ikke adresser som ender på `.pdf?download=1` eller mangler filendelse; bruk f.eks. `\.pdf` eller `/download/`.
- Samme adresse legges bare ved én gang. Har en rad over allerede tatt adressen, vises den ikke under den neste.
- Med *Bare første treff* tas bare den første passende adressen.

### Et felt har rød ramme

Feltet finnes ikke for den valgte elementtypen, typisk etter at elementtypen er endret. Fjern raden eller velg en elementtype som har feltet. Raden blir utelatt fra koden.

## Resultat i Zotero

### Forhåndsvisningen er riktig, men Zotero lagrer noe annet

- I Firefox bruker forhåndsvisningen forenklede utgaver av Zoteros hjelpefunksjoner (se [Brukerveiledning](brukerveiledning.md#59-forhåndsvisning)). Kjør translatoren i Edge, Chrome eller Scaffold for å se det eksakte resultatet.
- Siden er annerledes når Zotero lagrer den. Forhåndsvisningen bruker siden slik den ser ut i fanen; *Kjør alle tester* henter den på nytt uten JavaScript. Gir testen et annet resultat enn forhåndsvisningen, bygger nettstedet innholdet med JavaScript; slå på *Vent på skript* for testen.
- En annen translator kan ha vunnet. Kontroller at target passer (✓ under *Target*), og at prioriteten er lavere (et lavere tall) enn konkurrerende translatorer. Zotero Connector-ikonet viser hvilken translator som brukes når du holder musen over det.
- Filen er ikke lastet inn. Kontroller at den ligger i `translators`-mappen, og start Zotero på nytt.

### Forhåndsvisningen er riktig, men listesider gir tomme elementer

På listesider henter translatoren hver valgte side på nytt (`requestDocument`) og får da den statiske HTML-en fra serveren. Nettsteder som bygger innholdet med JavaScript etter at siden er lastet, har ikke metadataene i denne HTML-en, selv om de er synlige i nettleseren. Kontroller ved å se sidekilden (Ctrl+U). Står metadataene ikke der, må translatoren bruke nettstedets API, og det må gjøres i kode. Metatagger i `<head>` finnes nesten alltid i den statiske HTML-en; det er ett argument for å bruke dem (eller Embedded Metadata) der det er mulig.

### «Feil: No title specified for item»

Zotero lagrer ikke elementer uten tittel. Tittelfeltet (eller `caseName`, `nameOfAct` o.l. for typen) er tomt på denne siden. Se hvilken selektor som gir 0 treff, og legg eventuelt til en reservekilde (**+ hvis tom, bruk …**).

### Forhåndsvisningen står på «Starter Zoteros motor …» eller viser «The engine did not start»

Motoren startes i en skjult side når panelet åpnes, og bruker vanligvis under ett sekund. Last inn utvidelsen på nytt i `edge://extensions` eller `chrome://extensions`, og lukk og åpne panelet. Vedvarer feilen, se konsollen for sidepanelet (høyreklikk i panelet → *Inspiser*).

### En test feiler med «Kunne ikke hente siden»

Adressen gir en feilkode, krever innlogging, eller nettstedet blokkerer automatiske forespørsler. Åpne adressen i en fane for å se hva som skjer. Sider bak innlogging kan testes når du er logget inn i nettleseren, fordi forespørslene sendes med nettleserens informasjonskapsler.

### Translatoren ble borte eller endret seg etter en stund

Translatorer med samme ID som en translator i zotero/translators erstattes når Zotero henter oppdateringer. Se [Redigere eksisterende translatorer](redigere-eksisterende.md#9-viktig-om-translator-id-og-automatiske-oppdateringer).

## Åpne eksisterende translatorer

### «Zotero kjører ikke (eller connector-serveren er av)»

Start Zotero desktop. Utvidelsen kontakter Zotero på `http://127.0.0.1:23119`, den samme adressen som Zotero Connector bruker. Brannmur eller sikkerhetsprogramvare som blokkerer lokale tilkoblinger, kan også gi denne meldingen.

### «Kunne ikke laste: GitHub: HTTP 403»

GitHub tillater 60 uautentiserte forespørsler i timen per IP-adresse. Vent en stund, eller last ned filen fra [zotero/translators](https://github.com/zotero/translators) og åpne den med **Fra fil**.

### Importmeldingen er oransje

Filen har egendefinert kode, altså logikk ingen innstilling viser. Det er ikke en feil: Filen virker som før, og panelet endrer bare delene det forstår. Se [Redigere eksisterende translatorer](redigere-eksisterende.md#4-importmeldingen-og-advarslene) for hva hver advarsel betyr, og [kapittel 5](redigere-eksisterende.md#5-to-måter-å-lagre-på) der for hvordan panelet og koden henger sammen.

### «Dette styres av kode som innstillingene ikke kan endre»

Panelet skriver bare om kode det er sikkert på. Endre stedet i kodeeditoren (**Vis kode**), eller be Claude Code om å gjøre det.

### Innstillingene endrer seg ikke når jeg skriver i koden

Koden har en syntaksfeil. Den vises over editoren med linje og kolonne. Når den er rettet, leses innstillingene på nytt.

## Claude Code

### «Fikk ikke svar. Kjører claude-bridge.mjs, og er porten riktig?»

Broen må stå på i et terminalvindu så lenge du bruker Claude Code fra panelet. Start den på nytt med `node claude-bridge.mjs`. Bruker du `--port`, må samme port stå i panelet.

### «Tilkoblingskoden er feil»

Kopier koden på nytt fra terminalvinduet. Den endres bare når du starter broen med `--new-token`.

### «claude-bridge.mjs kjører, men fant ikke Claude Code»

Kontroller at kommandoen `claude` virker i et nytt terminalvindu. Er programmet installert et annet sted, start broen med `--claude <sti>`.

### «Claude Code meldte en feil»

Meldingen kommer fra Claude Code selv, f.eks. fordi du ikke er logget inn eller har nådd en bruksgrense. Start `claude` i terminalen for å se på det.

## Lagring

### Prosjektene mine er borte

Prosjekter lagres i nettleserprofilen. De forsvinner hvis utvidelsen avinstalleres eller nettleserdata for utvidelsen slettes. I Firefox kan data for en midlertidig lastet utvidelse gå tapt når den fjernes ved omstart. Last ned filene med *Bak inn innstillingene i filen* på som sikkerhetskopi; de kan åpnes igjen med **Åpne… → Fra fil**.

### Kan jeg bruke prosjektene på en annen maskin?

Ikke direkte. Last ned translatoren med innbakte innstillinger og åpne filen på den andre maskinen.

## Spørsmål

### Må jeg kunne JavaScript?

Nei, for translatorer som leser verdier direkte fra siden. Kunnskap om CSS-selektorer og regulære uttrykk er nyttig for å finjustere. For translatorer som må hente data fra et API, lese eksportformater (RIS, BibTeX) eller håndtere spesielle tilfeller, gir utvidelsen et utgangspunkt som videreutvikles i kode.

### Hva er forskjellen på «target» og URL-mønsteret under «Gjenkjenning»?

*Target* avgjør om Zotero i det hele tatt spør translatoren; den bør dekke hele nettstedet. URL-mønsteret under *Gjenkjenning* avgjør deretter om siden er en enkeltside. Listesider trenger også å være innenfor target.

### Bør jeg bruke Embedded Metadata?

Ja, når siden har `citation_*`- eller Dublin Core-metatagger. EM håndterer mange detaljer (personer, datoer, PDF-er, DOI-er) robust, og translatoren trenger bare å rette opp det som mangler. Panelet viser en grønn melding når siden ser ut til å egne seg.

### Hvilken lisens får translatorene jeg lager?

Translatorene får Zoteros standard lisensblokk (GNU Affero General Public License, versjon 3 eller senere), som zotero/translators krever. Selve utvidelsen har samme lisens.
