# Palintris for Meta Quest 2 – plattformvalg og plan

Skrevet 22.12.2026. Alle kilder lest samme dag; datoen i tabellene er sidens egen «last updated».
**[B]** bekreftet i kilde eller kode, **[A]** antatt, **[M]** må måles på brillene.

## Anbefaling

**WebXR med three.js, egen inngang i dette repoet, senere pakket som immersive PWA.**
Første spillbare versjon trenger ingen installasjon, betaling eller butikk, og spillreglene gjenbrukes uendret.

**Quest 2 er et dårlig langsiktig mål, men greit nå.** Meta avslutter plattformen:

| Hva | Frist | Kilde |
|---|---|---|
| Siste OS: Horizon OS v2.13, siste SDK v213 | ute hos alle mars 2027 | [Meta, 02.11.2026](https://developers.meta.com/vr/resources/quest-2-quest-pro-legacy-support/) [B] |
| Sikkerhetsoppdateringer | ut 2027 | samme [B] |
| **Nye apper med Quest 2-støtte i butikken** | **ut desember 2027** | samme [B] |
| Oppdatering av eksisterende apper | ingen sluttdato nå | samme [B] |
| Nettleserens motor etter v2.13 | ikke omtalt | åpen risiko |

Følge: test på Quest 2, men bygg så Quest 3/3S virker fra samme kode. WebXR gir det uten egne bygg. [A]

## Alternativene

| | Kjernen gjenbrukes | Quest 2 | Test på Mac/CI | Installasjon | Til første spillbare |
|---|---|---|---|---|---|
| **three.js + WebXR** | direkte | ja, 90 fps standard [B] | ja, emulator med Quest 2-profil [B] | `npm` | kortest |
| IWSDK 1.2 (Metas rammeverk på three.js) | direkte | ikke omtalt i README | innebygd emulering [B] | `npm`, eget three-fork, ECS, fysikk | kort |
| Babylon.js 9 | direkte | ja [A] | samme emulator [A] | `npm`, større motor | kort |
| WebXR som app (PWA) | direkte | [`quest2` er gyldig mål](https://developers.meta.com/vr/resources/publish-mobile-manifest/) [B] | APK må testes på brillene | JDK 17, Bubblewrap | steg 2, samme kode |
| Unity 6 | nei, C#-port | støttet [B] | egen simulator | tung | lang |
| Godot 4 | nei, port eller bro | nevnt i docs [B] | begrenset [A] | Godot, Android Studio, JDK 17 [B] | lang |
| Meta Spatial SDK | nei, Kotlin-port | ikke bekreftet | begrenset [A] | Android Studio | lang |
| Dagens 2D-spill som panel | alt | ja [A] | ja | ingen | nå, men ikke VR |

- **Hvorfor ikke IWSDK:** Meta kaller det «primary path» for WebXR. Det løser bevegelse, fysikk og romlig UI, som et stillesittende spill med under 15 brikker ikke trenger. Begge bygger på three.js, så et bytte senere rammer bare `src/vr`.
- **Når Unity er riktig:** hvis Palintris skal bli et stort VR-spill med tung grafikk. Da må reglene, løseren og testene portes og holdes like.
- **Svakhet ved valget:** WebXR har mindre ytelsesmargin enn nativt, og butikkveien for PWA er mindre brukt. Ytelsen er ikke målt. [M]

Kilder: [90 fps på Quest 2](https://developers.meta.com/vr/documentation/web/webxr-frames/) · [WebXR-oversikt, 21.07.2026](https://developers.meta.com/vr/documentation/web/webxr-overview/) · [hender i nettleseren](https://developers.meta.com/vr/documentation/web/webxr-hands/) · [IWSDK](https://github.com/meta/immersive-web-sdk) · [IWER](https://github.com/meta-quest/immersive-web-emulation-runtime) (2.9.2, `metaQuest2` funnet i pakken) · [PWA-pakking, 14.12.2026](https://developers.meta.com/vr/documentation/web/pwa-packaging/) · [Unity](https://docs.unity3d.com/Manual/xr-meta-quest.html) · [Godot](https://docs.godotengine.org/en/latest/tutorials/xr/deploying_to_android.html)

## VR-konseptet: kroppen er speilaksen

Spilleren sitter midt foran en bue av edelstener utenfor armlengdes avstand. Midten av rekken er rett foran ansiktet, litt under øyehøyde, så hvert par er én stein til venstre og én til høyre, like langt ut. Like par bindes sammen av en lysbue over bordet. Et palindrom er når alle buene lyser.

| Trekk | Med to hender | Med én hånd |
|---|---|---|
| Bytt | ta en stein, slipp den over naboen | samme, eller trykk på begge |
| Speil | ta hver ende, vri som et ratt, slipp | trykk på begge ender, trykk «Speil» |
| Roter | ta hver ende, skyv begge til siden, slipp | trykk på begge ender, trykk «Roter» |

- **Hender og kontrollere** gir samme trekk. Steinene tas med stråle, for de står 105 cm unna så armene får plass. Lener spilleren seg langt fram, kan de også tas direkte.
- **Komfort:** sittende, ingen kunstig bevegelse, alt innen ca. ±55°. Bordet stilles etter hodehøyden, og «Sentrer» flytter det.
- **Lesbarhet:** Knapt 19 cm steiner på 105 cm avstand (ca. 10°). De krymper først når rekken har mer enn ti steiner. Tekst minst 1°.
- **Respons:** hvert trekk gir gnister og vibrasjon. Nye par tenner buen, speiling gir ekstra gnister, og seier tenner parene utenfra og inn før stjernene kommer.
- **Fysikk:** steinene har fjær, tyngde og sprett (`src/vr/motion.ts`). De faller inn på brettet, hopper over hverandre, snur seg i en speiling og dytter naboene når de lander. Avviste trekk rister. Det er bare utseende: treff og regler bruker plassene i buen.
- **Verdenen:** spilleren står på en steinplattform i en sjø, midt i en åpen ruinhall med portalen foran (`src/vr/world/`). Alt er prosedyrisk; bare bildet inne i portalen kommer fra webspillets bakgrunn. «Sentrer» flytter verdenen med bordet, men gulvet blir på y = 0. Ved seier brer lyset seg ut fra portalen og nordlyset tennes.
- **Fargeblindhet:** hver stein har farge, form og bokstav, alltid på.
- **Redusert bevegelse** følger `prefers-reduced-motion`. VR-klienten får eget domene og kan ikke lese webspillets innstilling.
- **Ingen låsing til dagens verktøyregler:** VR-laget sender bare kommandoer og viser svaret fra kjernen. Med fast lengde legger gestlaget utsnittet midt mellom grepene, og ett trykk velger utsnittet rundt steinen.

Kravene til butikk, testkanaler og konto står med kilder i [test- og utrullingsoppskriften](quest-test-og-utrulling.md).

Åpent designvalg: spillkritikken roser folden der par ligger over hverandre. Buen bytter den mot kroppens symmetri. Det må brukertestes.

## Første skive

Fem ekte brett: `w1-01`, `w1-07`, `w2-01`, `w3-01`, `w3-04`. Bytt, roter, speil, angre, nullstill, seier, neste brett.

### Done
1. Alle fem brett kan løses gjennom VR-inngangen i emulatoren, med bytte, roter og speil utført som ekte kontroller- og håndbevegelser.
2. Reglene kommer fra `src/core` og `BoardSession`. Ingen regler er kopiert.
3. Avviste trekk gir tekst fra kjernens egen grunn. Også vri uten Speil og slipp utenfor rekken får svar.
4. Mistet sporing, systemmeny og avsluttet økt slipper alt uten å bruke et trekk.
5. Dagens webspill bygges med samme filer og innhold som før, og `package-lock.json` peker bare på det åpne npm-registeret.
6. Test- og utrullingsoppskrift i `docs/quest-test-og-utrulling.md`.

Ikke done før Sir har prøvd det: at det virker, føles bra og holder 90 bilder/s på Quest 2 (72 er reserve). Skiven er laget for å avgjøre dette tidlig; ikke bygg videre før prøven.

### Utenfor
Lås, joker, fjern, Speilglimt, kart, Daglig, Blitz, Ekspedisjonen, passthrough, flerspiller, betaling, APK og butikkmateriell. **Fremgang lagres ikke:** brettene er plukket på tvers av verdener og ville gitt stjerner på låste brett i webspillet.

### Oppbygging
- `quest.html` + `vite.quest.config.ts` → `dist-quest`. Eget bygg, så merge til main **ikke** publiserer VR-klienten.
- `src/vr/arc.ts` geometri og `src/vr/gestures.ts` gester: rene funksjoner, enhetstestes.
- `src/vr/game.ts` brettrekkefølge over `CampaignMode.load` og `BoardSession`.
- `src/vr/input.ts`, `table.ts`, `main.ts`: WebXR og three.js.
- `src/vr/world/`: `scenery.ts` bygger landskapet, `light.ts` baker lys og tåke i hjørnene, `shaders.ts` og `world.ts` tegner. Himmel og speilbilde bakes til kubekart ved oppstart.
- Mus virker som én hånd utenfor VR, så hvert brett kan spilles på Mac uten briller.
- Emulatoren lastes bare i dev, med `?emulator`.

### Verifisering
```bash
npm test && npm run typecheck && npm run lint && npm run build && npm run build:quest
npm run e2e          # inkluderer e2e/quest.spec.ts
npm run e2e:quest    # det ferdige VR-bygget
grep -c 'resolved.*fiken' package-lock.json   # skal være 0
```
Webspillet sammenlignes ved å bygge før og etter og sammenligne filene i `dist`.

## Risiko
| Risiko | Tiltak |
|---|---|
| Bildefrekvens [M] | én lyskilde, ingen skygger, få tegnekall, måler i spillet |
| To-håndsgester er slitsomme eller upresise [M] | én-håndsvei for alle trekk |
| Håndsporing mister hender som krysser [M] | vri utløses ved 45° eller 26 cm høydeforskjell mellom grepspunktene på steinene, så hendene trenger ikke krysse |
| Knip med vridd håndflate åpner systemmenyen [M] | egen rad i testoppskriften, knapper som reserve |
| Nettleseren på Quest 2 fryses | behold avhengighetene få, unngå nye WebXR-tillegg |
| Mekanikken endres etter brukertest av fast lengde | ingen regler i VR-laget |

## Åpne spørsmål til Sir
1. Er målet butikk, eller holder det med lenke og testkanal? Butikk gir personvernerklæring, ID-verifisering og nye krav.
2. Finnes en Quest 3/3S å teste på? Butikkappen bør leve etter 2027.
3. Buen eller folden, etter første prøve?
4. ~~Eget Vercel-prosjekt for VR-klienten?~~ Opprettet 23.12.2026: [palintris-vr.vercel.app](https://palintris-vr.vercel.app).
5. Er organisasjonen opprettet og verifisert, og er utviklermodus på?

## Status 22.12.2026
- Done 1–6 er oppfylt i emulatoren. Sir har spilt på en ekte Quest 2 og er fornøyd med avstand, fysikk og følelse. Bildefrekvensen der er ikke notert.
- Målt i emulert VR på første brett med kontrollere, begge øyne til sammen: 34 → 42 tegnekall og 4 000 → 130 000 trekanter da verdenen kom. Verdenen er seks tegnekall per øye. Bildefrekvensen på Mac sier ikke noe om Quest 2.
- Emulatoren avdekket at gripepunktet flytter seg når fingrene åpnes. Grepet fryses derfor idet knipet løsner.
- Sir har prøvd verdenen rundt spilleren på en ekte Quest 2 og målte 90 bilder/s. Teksten flimret litt; det er rettet og bekreftet på brillene.
