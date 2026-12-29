# Palintris

Palindrom-puslespill i Phaser 3, TypeScript og Vite, med en egen VR-klient i three.js.
README.md beskriver moduser, styring og mappestruktur. Skriv brukertekst, dokumentasjon og commits på norsk.

## Produksjon

**Push til `main` publiserer rett til [palintris.vercel.app](https://palintris.vercel.app/).** Vercel venter ikke på CI,
og `main` er ikke beskyttet på GitHub.

- Push aldri til `main`. Lag en branch og åpne en PR.
- Merge bare når eieren har bedt om det og CI er grønn.
- Eldre planer og logger i `docs/` gir egne fullmakter til push og publisering. De gjaldt bare den gangen.
- VR-klienten bygges til `dist-quest` og publiseres ikke av denne koblingen.

## Kommandoer

CI bruker Node 22.

```bash
npm ci
npm run dev                # webspillet på port 3000
npm run dev:quest          # VR-klienten på http://127.0.0.1:5180/quest.html
npm test                   # alle enhetstester (Vitest)
npm test -- src/core/__tests__/step.swap.test.ts    # én testfil
npm run typecheck          # app, node-config og e2e
npm run lint
npm run build              # webspillet til dist
npm run build:quest        # VR-klienten til dist-quest
npx playwright install chromium webkit              # én gang, før e2e
npm run e2e -- e2e/startup.spec.ts --workers=1      # én spec
npm run e2e -- --workers=1                          # alle
npm run e2e:release        # ferdig webbygg i Chromium og WebKit
npm run e2e:quest          # ferdig VR-bygg i Chromium
```

## Teststrategi

- **Regler og moduslogikk** (`src/core`, `src/game`, `src/content`) testes med Vitest i `__tests__` ved siden av koden.
  Disse mappene skal ikke importere Phaser, three.js eller scener. Bruk `fast-check` for egenskaper som skal gjelde alle brett.
- **Scener, gester og layout** testes med Playwright i `e2e/` mot dev-serveren. Les tilstand og koordinater gjennom
  `window.__palintris` med hjelperne i `e2e/helpers.ts`. Kroken finnes bare i utviklingsbygget.
- **Ferdige bygg** testes i `e2e/production` og `e2e/quest-production`, uten testkroker.
- Mens du jobber: kjør testene som dekker endringen. Før PR: `npm test`, typecheck, lint og build, pluss berørte e2e-specs.
  CI kjører hele settet på hver push.
- Playwright tegner i programvare og er tung. Bruk `--workers=1` lokalt.
- Visuelle endringer sjekkes i 360×640, 390×844, 844×390 og 1440×900.

## Fallgruver

- `src/content/campaign.v1.json` er generert. Endre `src/content/recipes.ts` og kjør `npm run build:campaign`, ikke rediger
  filen for hånd. Øk `CONTENT_VERSION` når nivåformatet eller genereringen endres.
- Fremgang ligger i spillerens `localStorage`. Endringer i lagringen må tåle eksisterende data.
- Legg aldri `.js` uten hash i filnavnet i `public/assets`. `vercel.json` gir dem ett års `immutable` cache.

## Dokumentasjon

- `docs/art-direction.md`: visuell retning og ressurser. Les før visuelle endringer.
- `docs/spillkritikk-2026-12-22.md`: siste spillgjennomgang og prioriterte forbedringer. Les før endringer i mekanikk eller brett.
- `docs/quest-plan.md` og `docs/quest-test-og-utrulling.md`: plattformvalg, testing og utrulling for VR.
- `docs/release-v1.md` og `docs/release-expedition.md`: omfang og verifisering av utgivelsene.
- `docs/sidecar.md`: lokal språkmodell som spiller brettene (`npm run sidecar`).
- `docs/superpowers/specs` og `docs/superpowers/plans`: design og planer per funksjon, datert. Koden gjelder der de er uenige.
- `.claude/agents/spillkritiker.md`: agent som spiller og vurderer spillet. Bruk den etter endringer i mekanikk, brett eller progresjon.
