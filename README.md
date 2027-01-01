# Palintris

Palindrom-puslespill bygget med Phaser 3, TypeScript og Vite. Hvert brett er en rekke
symbolbrikker; målet er å gjøre rekken til et palindrom med færrest mulig trekk, innenfor
et trekkbudsjett.

## Moduser

- **Speilekspedisjonen** – ni rom med veivalg, tre liv og seks relikvier. Velg mellom flere trekk eller høyere poeng, bygg spillestilen din med relikvier etter rom 2, 4, 6 og 8, og møt tre voktere. Trekk er bindende; et livsoffer gir et nytt forsøk på rommet. Reisen og rekordene lagres i nettleseren.

- **Kampanje (hovedreisen)** – 90 nivåer over 6 verdener, generert av `scripts/build-campaign.ts`. Hver verden introduserer en ny
  mekanikk: bytt naboer, roter et utsnitt, speil et utsnitt, låste brikker, joker og
  fjerning av brikker. Sterke førsteforsøk kan gi en frivillig mestringsprøve som åpner neste verden tidligere,
  og reiseprøvene «To flytt» og «Din midtbrikke» legger til flyttekvote og valgfri midtbonus.
- **Daglig** – ett felles brett per dag (UTC), med streak. Brettet har 9 eller 10 brikker og bare dagens regel:
  Speil 4, Speil 6, Roter 3, Roter 4 eller Roter 5. Målet er 3 trekk tidlig i uken og 5 i helgen.
  «Utfordre en venn» deler en lenke til brettet du løste. Vennen får samme brett, også en senere dag, ser hvem som
  trengte færrest trekk og forsøk, og kan sende en lenke tilbake med sitt resultat. Gamle brett teller ikke i streaken.
- **Blitz** – tidsbegrenset kø av brett uten trekkgrense.
- **Fri spilling** – uendelig genererte brett per verden, for øving.
- **Sticky-prototype (kun lokal utvikling)** – tre prøvebrett med koblede speilpar. Paret flyttes sammen og trekkes inn mot midten ved seier.

## Slik spiller du

Hele rekken skal være lik fra begge ender. Bytt nabobrikker ved å dra eller trykke på begge.
Hold og dra over flere brikker for å velge et utsnitt når rotasjon eller speiling er tillatt.
Noen brett har **fast lengde**, for eksempel «Speil 4» eller «Roter 3». Da virker ett verktøy på nøyaktig så mange
brikker: trykk på brettet, dra rammen dit den skal, og velg retning eller speiling. Nabobytte finnes ikke der.
Tillatte verktøy vises på brettet, og «?» øverst til høyre viser en kort hjelp for dem.
Angre og Nullstill lar deg prøve igjen i de vanlige modusene; Meny avslutter brettet.
**Speilglimt** i kampanjen: ett glimt per tre ulike løste brett (maks 30). Et glimt viser neste trekk på en
korteste løsning; du flytter selv. Hjelp gir vanlige stjerner, men teller ikke som sterkt forsøk.
I Speilekspedisjonen er trekk bindende. Meny og omlasting bevarer forsøket;
«Ofre ett liv» gir et nytt forsøk på samme rom.

På tastatur: piltaster flytter markøren, mellomrom velger, og neste pil bytter med naboen.
Shift + pil velger utsnitt; Q/E roterer og W speiler. Z angrer, R tilbakestiller,
J setter inn joker og X fjerner en brikke når verktøyet er tilgjengelig.
Med fast lengde flytter pilene rammen, og Shift + pil flytter bare markøren, for J og X.
H viser hjelp for brettet, og G bruker Speilglimt der det finnes.
Enter eller mellomrom trykker hovedknappen i menyen og på resultatskjermen, og Enter eller Escape lukker hjelpen.

Fremgang og innstillinger lagres i denne nettleseren. Ingen konto eller synkronisering.
Ved blokkert lagring fungerer spillet, men fremgangen forsvinner ved omlasting eller når siden lukkes.

## Utvikling

```bash
npm install       # installer avhengigheter
npm run dev        # dev-server (Vite)
npm test           # enhetstester (Vitest)
npm run typecheck   # tsc --noEmit for app og node-config
npm run lint        # ESLint over src, scripts og e2e
npm run build        # tsc + vite build
npm run e2e           # Playwright, ende-til-ende
npm run e2e:release   # statisk produksjonsbuild i Chromium og WebKit
npm run build:campaign  # regenerer kampanjenivåene
npm run build:daily     # regenerer listen over dagens brett
```

## VR (Meta Quest)

Egen klient i `quest.html` og `src/vr`, bygget med three.js og WebXR på samme spillkjerne. Første skive har fem brett.
Den bygges til `dist-quest` og publiseres ikke sammen med webspillet.

```bash
npm run dev:quest     # http://127.0.0.1:5180/quest.html, spill med mus
npm run build:quest   # bygg til dist-quest
npm run e2e:quest     # røyktest av det ferdige bygget
```

Se [plan og plattformvalg](docs/quest-plan.md) og [test og utrulling](docs/quest-test-og-utrulling.md).

## Struktur

- `src/core` – ren spillogikk uten Phaser: brikker, trekk, regler, løser, poengsum,
  lagring.
- `src/content` – kampanjeoppskrifter og det bygde nivåsettet
  (`campaign.v2.json`).
- `src/game` – modusspesifikk logikk (kampanje, daglig, blitz, fri spilling),
  gestikk-tolkning og brettsesjonen scenen kjører mot.
- `src/theme` – farger, fonter og andre designtokens.
- `src/audio` – lyd og musikk.
- `src/scenes` – Phaser-scener (meny, brett, verdenskart, resultater, innstillinger).
- `src/vr` – VR-klienten: bue, gester, WebXR-inndata og three.js-scenen.
- `scripts` – frittstående verktøy, blant annet kampanjegeneratoren.
- `e2e` – Playwright-spesifikasjoner som kjører mot en ekte dev-server.

## Innhold

Kampanjen ligger ferdig bygget i `src/content/campaign.v2.json` (`contentVersion: 2`).
Filen genereres fra oppskriftene i `src/content/recipes.ts` via:

```bash
npm run build:campaign
```

Et nivå eller en oppskrift får fast lengde med `segmentLength`. `makeRules` avviser lengden sammen med Bytt, eller med
både Roter og Speil. Prøvebrett med fast lengde åpnes lokalt på `/?mode=fastlengde`.

Byggeskriptet avviser brett som:

- har samme mønster som et tidligere brett, også med andre farger eller speilvendt
- når målet uten verdenens verktøy: Roter eller Speil fra verden 2, låsene i verden 4, joker eller Fjern i verden 5 og 6
- når målet når spilleren bare parer brikkene utenfra og inn (fra verden 2, ikke introbrettene)

Når kampanjebrettene endres, økes `CAMPAIGN_VERSION` i `recipes.ts`, og de gamle målene legges i
`src/content/legacyTargets.ts`. Nivå-ID-ene er de samme, så stjerner, åpne verdener og sterke forsøk følger
med spilleren. `CONTENT_VERSION` gjelder brettene som genereres mens man spiller, og er uavhengig av kampanjen.

Dagens brett ligger i `src/content/daily.v2.json`: 182 brett, altså et halvt år før listen begynner på nytt.
`npm run build:daily` lager listen og avviser brett som løses på målet utenfra og inn, eller ofte ved grådig spill.
Lenken `/?utfordring=<dato>.<DAILY_VERSION>.<trekk>.<forsøk>` bærer hele utfordringen; ingenting lagres på en server.
Et nytt forsøk begynner når brettet er løst, og når spilleren går tilbake til start etter minst to trekk.
En ny `DAILY_VERSION` gjør gamle lenker ugyldige; da vises dagens brett med en forklaring.
Øk `DAILY_VERSION` i `src/content/daily.ts` når listen endres, så påbegynte og lagrede brett ikke blandes med nye.

## Deploy

Prosjektet er satt opp for Vercel (`vercel.json`): `npm run build` bygger til `dist`,
som serveres statisk.

Vercel-prosjektet `cyclaw/palintris` er koblet til `runepeter/palintris` på GitHub.
Push til `main` publiserer automatisk på [palintris.vercel.app](https://palintris.vercel.app/).
Hashede skript under `/assets` får ett års `immutable` cache (`vercel.json`); legg derfor aldri uhashede `.js` i `public/assets`.

Installer testnettlesere med `npx playwright install chromium webkit` før lokal fullverifisering.
CI kjører også produksjonstestene: oppstart, første seier, lagring, innstillinger og blokkert lokal lagring.
Skrifter og grafikk ligger lokalt i `public`; skriftlisensene følger med.

Se [utgivelsesstatus](docs/release-v1.md) for verifisering og siste publiseringssteg.
