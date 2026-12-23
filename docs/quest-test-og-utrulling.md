# Palintris VR: test og utrulling

Skrevet 22.12.2026. Kildene er lest samme dag; datoen etter hver lenke er sidens egen.
Sir har prøvd klienten på en ekte Quest 2 over USB, og målte 90 bilder/s med verdenen på plass. Resten av tabellen under er ikke gått gjennom punkt for punkt.

## På Mac

```bash
npm ci
npm run dev:quest            # http://127.0.0.1:5180/quest.html
```

- **Mus:** dra en stein over naboen. Trykk på begge ender av et utsnitt for Roter og Speil.
- **Emulert Quest 2:** `/quest.html?emulator`, trykk «Start i VR». Hender og kontrollere styres av testene, ikke av musen. To-håndsgrep kan derfor ikke spilles manuelt på Mac.
- **Automatisk:** `npx playwright test quest.spec.ts` spiller alle fem brett med kontrollere, hender og mus. `npm run e2e:quest` prøver det ferdige bygget.

Emulatoren viser at logikk og inndata virker. Den sier ingenting om ytelse, håndsporing, komfort eller lesbarhet.

## På brillene

### Én gang (Sir)
1. Vær med i en utviklerorganisasjon, ha verifisert konto og være minst 18 år. ID-kontroll av organisasjonen er ikke nevnt som krav for utviklermodus.
2. Meta Horizon-appen på mobilen → brillene → Headset Settings → Developer Mode → på.
3. Koble til Mac med USB-C-kabel som overfører data. Velg «Always allow from this computer» i brillene.

Kilde: [enhetsoppsett, 13.11.2026](https://developers.meta.com/vr/documentation/native/android/mobile-device-setup/)

### Hver gang
```bash
export PATH="$PATH:$HOME/Library/Android/sdk/platform-tools"
adb devices                          # skal vise «device», ikke «unauthorized»
npm run build:quest && npm run preview:quest
adb reverse tcp:5181 tcp:5181        # i et annet terminalvindu
```
Åpne `http://localhost:5181/?fps` i nettleseren på brillene og trykk «Start i VR».
Bruk `localhost`, ikke Mac-ens IP-adresse: WebXR krever HTTPS eller localhost.

- **Logger og feilsøking:** åpne `chrome://inspect/#devices` i Chrome på Mac, velg fanen, **inspect**. Kilde: [fjernfeilsøking, 20.11.2026](https://developers.meta.com/vr/documentation/web/browser-remote-debugging/)
- **Bildefrekvens:** `?fps` viser snitt, tregeste bilde og tegnekall under panelet. Quest 2 går som standard i 90 ([WebXR-frekvens](https://developers.meta.com/vr/documentation/web/webxr-frames/)).

### Første prøve, ca. 10 minutter
Prøv dette før noe mer bygges. Svarene avgjør om grepene skal beholdes.

| Se etter | Godt nok | Hvis ikke |
|---|---|---|
| Bildefrekvens under spill i 2 min | 90, tregeste under 22 ms | senk til 72 eller kutt grafikk |
| Verdenen: snu deg helt rundt, se opp og ned | ingen kanter eller tomrom, ingen svimmelhet, gulvet ligger der gulvet er | meld retningen |
| Bildefrekvens når du ser mot portalen, mot tårnet bak og ned i vannet | 90 i alle tre | kutt trekanter i `scenery.ts` eller forenkle vannet i `shaders.ts` |
| Tid fra siden åpnes til «Start i VR» vises | under 4 s | mindre himmelkart (`SKY_SIZE` i `world.ts`) |
| Plass til armene med steinene 105 cm unna | hendene går ikke inn i steinene, og strålen treffer lett | juster `DISTANCE` i `src/vr/arc.ts` |
| Armer etter 5 min med steinene i øyehøyde | ikke slitne | senk raden litt |
| Gnister, vibrasjon og seier | motiverer uten å forstyrre | mer eller mindre |
| Fysikken: fall, hopp, snurr og dytt | føles levende, og steinen følger hånden uten merkbar forsinkelse | juster tallene i `src/vr/motion.ts` |
| Rekkevidde sittende | strålen når ytterste stein uten å lene seg | mindre bue |
| Steiner og tekst | leses uten å lene seg frem | større |
| Bytt med kontroller, så med hender | riktig stein 9 av 10 ganger | større gripesone |
| **Speil:** vri begge ender (brett 4) | utløses når du vil, ikke ellers | bare knapp |
| **Roter:** skyv begge ender (brett 3) | samme | bare knapp |
| Knip med begge hender | åpner ikke systemmenyen | flytt grepet, bruk knapper |
| Meta-knappen midt i et grep | steinen går hjem, ingen trekk brukt | meld feil |
| «Sentrer», og hold Meta-knappen | bordet kommer foran deg | meld feil |
| Kropp og hode etter 10 min | ingen kvalme eller vond nakke | hev raden |
| Buen | parene leses lett | prøv folden fra webspillet |

Knip med håndflaten mot deg er [reservert for systemet](https://developers.meta.com/vr/documentation/web/webxr-hands/). Derfor er den raden viktig.

## Utrulling

| Steg | Hva | Hvem | Krever |
|---|---|---|---|
| 1 | Spill via USB, som over | Sir | utviklermodus |
| 2 | Ny versjon på [palintris-vr.vercel.app](https://palintris-vr.vercel.app) | Claude publiserer når Sir ber om det | innlogget Vercel-CLI |
| 3 | Del lenken med testere | Sir | ingenting fra Meta |
| 4 | Pakk som app og installer over USB | Claude bygger, **Sir eier nøkkelen** | JDK 17, Bubblewrap |
| 5 | Lukket testkanal (ALPHA) | Sir laster opp og inviterer | app i dashbordet, aldersgruppe |
| 6 | Butikk | Sir sender inn | verifisering, personvern, materiell |

**Steg 1–3 holder for å avgjøre om spillet er verdt en butikkapp.**

### Steg 2: nettadresse
- Vercel-prosjektet `cyclaw/palintris-vr` får det ferdige bygget lastet opp direkte. Åpent for alle med adressen.

```bash
npm run build:quest
npx vercel deploy dist-quest --prod --project palintris-vr --scope cyclaw
```

- **Ikke** koble prosjektet til repoets rot: `vercel.json` der bygger webspillet.
- Merge til `main` publiserer ikke VR-klienten. Den er bare med i `dist-quest`.

### Steg 4: app
Appen er et skall som åpner [palintris-vr.vercel.app](https://palintris-vr.vercel.app) rett i VR. Ny versjon av spillet krever derfor bare steg 2. Appen bygges på nytt når noe i `quest-app/twa-manifest.json` endres; øk da `appVersionCode`.

```bash
node quest-app/build.mjs     # usignert app
quest-app/signer.sh          # Sir, i egen terminal: spør om passordet
adb install -r quest-app/build/palintris.apk     # ligger under «Unknown Sources»
```
- Krever JDK 17 i `~/.bubblewrap/jdk` (eller `JAVA17_HOME`) og Android SDK med `build-tools` 35.0.0 og `platforms` 34.
- `quest-app/site` publiseres sammen med VR-klienten: manifest, ikoner og `/.well-known/assetlinks.json`. Fingeravtrykket der må stemme med nøkkelen, ellers starter ikke appen ([14.12.2026](https://developers.meta.com/vr/documentation/web/pwa-packaging/)).
- **Signeringsnøkkelen** ligger hos Sir i `~/palintris-nokkel`, utenfor repoet. Ta sikkerhetskopi. Uten den må appen avinstalleres før en ny kan legges inn.
- Metas veiledning ber om å opprette appen i dashbordet først. Installasjon over USB gikk uten.
- Sir har bekreftet på Quest 2 (23.12.2026) at appen starter rett i VR.
- Appen vises uten ikon i «Unknown Sources», selv om ikonet er med i APK-en. Loggen viser at systemet slår opp appen i Metas bibliotek og ikke finner den. Installert via testkanalen (steg 5) får den ikon og plass blant de andre appene.

### Steg 5: testkanal
- ALPHA, BETA og RC er lukkede kanaler, normalt inntil 200 testere. Inviterte må være minst 18 år ([kanaler, 01.12.2026](https://developers.meta.com/vr/resources/publish-release-channels/)).
- Bygget må følge pakkekravene også i ALPHA (samme side).
- Aldersgruppe må velges også for testkanaler ([28.10.2026](https://developers.meta.com/vr/resources/age-groups/)).
- **Prøvd 23.12.2026:** versjon 2 ligger i ALPHA og er installert på Quest 2 derfra, med eget ikon.
- Rekkefølge: opprett appen, last opp signert `palintris.apk` til ALPHA, og inviter deretter brukere. «Invite users» er sperret til et bygg er lastet opp. Eieren må også invitere seg selv.
- Ikonet (`quest-app/site/icons/icon-512.png`) lastes opp under App Submissions → appnavnet → Assets. «Submit for Review» trengs ikke.
- Avinstaller en USB-utgave før installasjon fra kanalen.
- Hvert nytt bygg må ha høyere `appVersionCode`. Nytt spillinnhold krever bare steg 2.

### Steg 6: butikk
- **Verifisering:** admin med offentlig ID, eller virksomhet med registreringsdokumenter. Kreves for å publisere og oppdatere ([09.12.2026](https://developers.meta.com/vr/resources/publish-organization-verification/)).
- **Tekniske krav** ([15.12.2026](https://developers.meta.com/vr/resources/publish-quest-req/)): jevn bildefrekvens, bilde innen 4 s, pause og skjulte hender når systemet tar over, personvernerklæring, støtteadresse.
- **Materiell:** logo, forsidebilde, fem skjermbilder fra spillet.
- **Tid:** Meta ber om innsending minst to uker før lansering ([08.05.2026](https://developers.meta.com/vr/resources/publish-submit/)). Faktisk behandlingstid er ikke oppgitt.
- **Frist:** nye apper med Quest 2-støtte tas imot ut desember 2027 ([02.11.2026](https://developers.meta.com/vr/resources/quest-2-quest-pro-legacy-support/)).
- **Ubekreftet:** en utvikler melder at PWA-er alltid er gratis i butikken. Metas sider sier ikke noe om det. Sjekk i dashbordet før en betalt app planlegges.
