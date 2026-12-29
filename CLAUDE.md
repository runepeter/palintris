# Palintris

Palindrom-puslespill i Phaser 3, TypeScript og Vite. Egen VR-klient i three.js/WebXR på samme spillkjerne.
Moduser, kontroller og mappestruktur står i [README](README.md).

## Prod

- Push til `main` publiserer rett til palintris.vercel.app. Alt går via branch og PR; merge krever eksplisitt ja fra eieren og grønn CI.
- Vercel venter ikke på CI, og `main` er ikke beskyttet på GitHub. Ingenting stopper en feilaktig push.
- Eldre planer og logger i `docs/` gir egne fullmakter til push og publisering. De gjaldt bare den gangen.
- Repoet er offentlig: ingen hemmeligheter eller private opplysninger i kode, dokumenter, commits eller PR-er.

## Kommandoer

Node 22, som i CI. Installer med `npm ci`.

```bash
npm run dev                          # spillet
npm run dev:quest                    # VR-klienten, spilles med mus
npm test                             # alle enhetstester
npx vitest run src/core              # et utvalg
npm run typecheck && npm run lint
npm run build && npm run build:quest
npx playwright install chromium webkit   # én gang, før E2E
npm run e2e -- board.spec.ts         # én spec; uten argument kjøres alle
npm run e2e:release                  # produksjonsbygget, Chromium og WebKit
npm run e2e:quest                    # VR-bygget
```

Før PR: `npm test`, typecheck, lint, begge bygg og E2E-spesifikasjonene endringen berører.
Endringer i oppstart, lagring eller bygg krever også `e2e:release`; endringer i `src/vr` eller felles kjerne krever `e2e:quest`.

## Arkitektur

- `src/core` og `src/game` er uten Phaser og three.js. Regler og moduslogikk hører hjemme der; `src/scenes` og `src/vr` viser tilstand og tar imot inndata.
- `src/content/campaign.v2.json` er generert. Endre `src/content/recipes.ts` og kjør `npm run build:campaign`, aldri JSON-filen for hånd. README forklarer når `contentVersion` skal økes.
- Lagret fremgang ligger i spillernes nettlesere (`src/core/storage.ts`). Endringer i formatet må tåle eksisterende lagring.
- Prototyper (sticky, fast lengde) og testkroken `window.__palintris` er sperret bak `import.meta.env.DEV`, og skal ikke kunne åpnes i produksjon.
- Ikke legg uhashede `.js` i `public/assets`; skript under `/assets` caches i ett år.

## Tester

- Test logikk i `src/core` og `src/game` med Vitest, uten mocking når det kan unngås. Feilrettinger starter med en test som feiler.
  Bruk `fast-check` for egenskaper som skal gjelde alle brett.
- E2E spiller med ekte inndata mot dev-serveren og leser tilstand via `e2e/helpers.ts`. Vent på tilstand, ikke på faste pauser.
- Ikke kjør annen tung last samtidig med E2E; Phaser-testene er tidsfølsomme.
- Produksjonstestene i Chromium bruker SwiftShader med vilje: GPU-banen kan henge når skjermen sover.
- Synlige endringer kontrolleres i kjørende spill på 360×640, 390×844, 844×390 og 1440×900.

## Språk

Norsk i spilltekst, dokumentasjon, kommentarer, testnavn og commits. Commits har prefiks: `feat:`, `fix:`, `test:`, `docs:`.

## Mer å lese

- [Visuell retning](docs/art-direction.md)
- [Spillkritikk, desember 2026](docs/spillkritikk-2026-12-22.md): kjente svakheter i mekanikk og brett
- [VR-plan](docs/quest-plan.md) og [test på brillene](docs/quest-test-og-utrulling.md)
- [Lokal spillende modell](docs/sidecar.md)
- [Første utgivelse](docs/release-v1.md) og [Speilekspedisjonen](docs/release-expedition.md): omfang og verifisering
- [spillkritiker](.claude/agents/spillkritiker.md): agent som spiller og vurderer spillet. Bruk den før større designvalg og etter endringer i mekanikk, brett eller progresjon.
- `docs/superpowers/`: tidligere spesifikasjoner og planer. Historikk, ikke fasit; koden gjelder.
