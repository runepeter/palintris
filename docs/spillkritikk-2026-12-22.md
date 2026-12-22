# Palintris – spillkritikk, 22.12.2026

Merking: **[O]** observert i kjørende spill, **[B]** beregnet, **[V]** faglig vurdering.
Tider er fra headless Chromium på denne maskinen, ikke mobilmålinger.

## 1. Verdikt: 6 av 14
Palintris har en lettfattelig idé, en sterk brikkekunst og en smart brettfold, men for lite puslespill under. Fra verden 2 finnes en oppskrift uten fremsyn som løser alle 75 brett innenfor budsjettet: ta ytterste umake par, hent maken, gjenta. Bygg mer motstand i verktøyene og et kuratert brettsett før dere pusser flere skjermer eller legger til moduser.

## 2. De tre viktigste endringene
**1. Gi Roter og Speil en begrensning (stor).**
- Hva: fast lengde per brett, for eksempel «Speil 4» eller «Roter 3», eventuelt et fast antall bruk.
- Hvorfor: i dag kan enhver brikke flyttes hvor som helst i ett trekk. For 7 og 8 brikker (AABBCCD, AABBCCDD) er ingen stokking mer enn 3 trekk unna mål. Med bare Speil 4 er maks 6 trekk, og grådig spill når målet i 0–6 % av brettene med minst tre trekk, mot 38–79 % i dag. [B]
- Virket hvis: oppskriften når målet på under 20 % av brettene etter introene, og målene spenner over 2–6.
- Prøv først ti håndvalgte brett på ekte spillere. Fast lengde kan føles vilkårlig; det kan ikke jeg avgjøre.

**2. Bygg brettsettet på nytt med kvalitetskrav (middels).**
- Hva: avvis brett som er like etter fargebytte og speilvending, brett der verdenens verktøy ikke trengs, og brett oppskriften løser på målet. Kutt verden 1 til 8–9 brett.
- Hvorfor: 90 brett er 75 ulike mønstre, og målet er 2–3 i hele verden 2–4. [B]
- Virket hvis: ingen duplikater, verktøyet trengs på minst 10 av 15 brett, og hver verdens siste brett er blant dens tre vanskeligste.

**3. Kortere vei til neste brett, og svar på alle avviste trekk (liten til middels).**
- Hva: trykk hopper over seiersanimasjonen, resultatet viser stjerner og én fremdriftslinje, avviste drag får rist og tekst, og «Hele brettet» fjernes.
- Hvorfor: i verden 1 var ventetiden etter siste trekk lengre enn spilletiden for en rask spiller. [O]
- Virket hvis: under 1 s fra siste trekk til «Neste» kan trykkes, og ingen drag ender uten respons.

## 3. Score per akse
| Akse | Score | Begrunnelse |
|---|---|---|
| Kjernemekanikk | 1 | Nabobytte gir ekte rekkefølgevalg (w1-07, w1-10). Fri Roter fjerner dem. I verden 5–6 krever tre stjerner likevel tanke: oppskriften når målet på bare 6 av 30. |
| Brettdesign og kurve | 0 | 15 overflødige brett, flate mål, Speil trengs på 2 av 15 brett i Speil-verdenen, og w6-15 er et svakt sluttbrett. |
| De første fem minuttene | 1 | Første trekk lykkes uten lesing. Etterpå vises fire fremdriftsbegreper etter ett trekk. |
| Feil og gjenoppretting | 1 | Angre er rask og gir trekket tilbake. Men tap skjer nesten bare ved sløsing, og årsaken forklares ikke. |
| Respons og «game feel» | 1 | Hvert verktøy har egen bevegelse, tekst og lyd. Seieren kan ikke hoppes over, vibrasjon finnes ikke, og noen drag avvises i stillhet. |
| Motivasjon og moduser | 1 | Blitz og Ekspedisjonen har egne grunner til å finnes. Daglig er et verden 3-brett på 2–3 trekk. Slutten på reisen markeres ikke. |
| Visuelt og lesbarhet | 1 | Brikkene er tydelige med farge, symbol og bokstav. Alle verdener ser like ut, og verktøyene er tekstbokser. |

## 4. Funn
### Kritisk
**K1. En oppskrift slår kampanjen fra verden 2.** [B]
- Løser 75 av 75 brett innenfor budsjettet, uansett hvilken side den begynner på.
- Når målet på 15/15, 12/15, 10/15, 4/15 og 2/15 i verden 2–6 når den beste siden velges. Minst to stjerner på 73 av 75.
- Følge: puslespilleren har sett hele spillet når oppskriften sitter, trolig i verden 2. [V]
- Mot funnet: jeg har ikke sett mennesker spille. Mange finner kanskje ikke oppskriften raskt.

### Stor
**S1. Brett gjentas.** [B] Like etter fargebytte og speilvending:
- w1-03 = 08 = 09, w1-05 = 13
- w2-02 = 03, w2-08 = 09 = 11, w2-10 = 15
- w3-08 = 13, w3-09 = 15, w3-10 = 11 = 12 = 14
- På tvers: w1-15 = w2-01, w2-10 = w3-08, w2-14 = w3-10
- Tolv kan kuttes innenfor egen verden uten at et mønster går tapt.

**S2. Nye verktøy endrer ikke tenkningen.** [B]
- Speil trengs for målet bare på w3-01 og w3-04. Resten av verden 3 løses like kort med verden 2-verktøy.
- Låsene hever målet på 9 av 15 brett i verden 4, men gir også færre valg. 10 av 15 kan løses med bare nabobytte innenfor budsjettet, mot 4 av 15 i verden 3.
- Joker og Fjern er godt brukt: ingen brett i verden 5 når målet uten hånden.

**S3. Ventetid etter seier.** [O]
- 1,9–2,4 s i verden 1, 2,6–2,8 s i verden 2 og 3,8 s på w6-15, før resultatskjermen. To trykk underveis hjalp ikke.
- Verden 1, brett 1–12, spilt optimalt: 23 s spill og 28 s venting.

**S4. Drag til en brikke som ikke er nabo, gir ingen forklaring.** [O]
- Brikken går tilbake uten tekst. Teksten «Ikke naboer» finnes, men `fromDragTile` i `src/game/gestures.ts` returnerer ingenting her.
- Dette er et av de mest sannsynlige feiltrekkene til en nykommer. [V] Bilde: `88-dra.png`, `88-slipp1.png`.

**S5. «Hele brettet» er unødvendig og delvis ødelagt.**
- Trengs ikke for målet på noen av de 75 brettene med rotasjon. [B]
- Vises aktiv på w4-15, der låsene gjør at den alltid avvises. 24 brett har lås. Feilteksten kuttes av venstre skjermkant. [O] Bilde: `52-hele-1.png`.
- Mangler på 360×640 og 844×390, så spillet klarer seg allerede uten. [O]

**S6. For mange belønningsbegreper for tidlig.** [O]
- Etter ett eneste trekk: stjerner, «Første seier», Speilglimt 0, 1/3 til neste glimt, 1/3 sterke forsøk og «Sterkt forsøk». Bilde: `06-win-1229.png`.
- Små tekster ligger oppå portalrammen og er vanskelige å lese.
- «Sterkt forsøk» straffer Angre og har en skjult tidsgrense (`src/game/mastery.ts`). Det motarbeider utforsking. [V]

**S7. Daglig mangler egen identitet.** [B]
- 112 dager: mål 2 på 46 dager og mål 3 på 66. Samme verktøy som verden 3. Oppskriften når målet på 53 dager selv når den alltid tar samme side.
- Forslag: ett større, håndplukket brett med dagens regel, og del løsningen som et mønster.

### Liten
- **L1.** Bytte av to like brikker koster et trekk uten synlig endring (w1-02). [O] Avvis det gratis.
- **L2.** Tomt budsjett gir «Ingen vei videre herfra», ikke «Tom for trekk». [O]
- **L3.** Utfordringene har ingen låsing. En ny spiller fikk Roter-brett i Blitz uten introduksjon. [O]
- **L4.** Valgt utsnitt vises som blekere brikker og ligner deaktivert. [O] Bilde: `89-utsnitt.png`. Bruk en felles ramme.
- **L5.** Etter siste brett: «Perfekt harmoni», «Første seier» og to knapper til samme kart. [O, konstruert lagring] Bilde: `86-ferdig.png`.
- **L6.** «Sticky · prøve» er engelsk utviklerspråk i en ellers gjennomført norsk verden. [O]
- **L7.** Nullstill har rød ramme også når det ikke er noe å nullstille. [O]
- **L8.** Verdenene skilles bare av aksentfarge. Samme bakgrunn i alle seks. [O]

### Tilgjengelighet
- Form, farge og bokstav skiller brikkene også uten fargeblind-mønster. Mønsteret er svakt på brikker rundt 50 px. [O]
- Brikkene er 46 px på 13-brikkersbrettet i 360×640, altså små, men over 44. [O]
- Redusert bevegelse finnes, men ble bare lest i kode. Tastatur ble ikke spilt.

### Issue #6: knapperaden
Enig i observasjonen: w5-03 har sju kontroller i tre rader. Det er ikke førsteprioritet, fordi en ryddigere rad ikke gjør brettene mer interessante. Gjør den billige delen nå: fjern «Hele brettet», og skjul Speilglimt når saldoen er 0. Vent med full omforming til verktøyreglene er bestemt, ellers må raden tegnes to ganger.

## 5. Brettanalyse [B]
| Verden | Brikker | Mål 1/2/3/4 | Gode førstetrekk | Grådig når mål | Grådig løser | Tilfeldig løser | Oppskrift når mål | Nytt verktøy trengs for målet |
|---|---|---|---|---|---|---|---|---|
| 1 Bytt | 4–6 | 3/6/6/0 | 71 % | 79 % | 91 % | 71 % | ikke testet | – |
| 2 Roter | 5–7 | 0/7/8/0 | 69 % | 42 % | 94 % | 18 % | 15/15 | 15/15 |
| 3 Speil | 6–8 | 0/7/8/0 | 58 % | 63 % | 94 % | 7 % | 12/15 | 2/15 |
| 4 Lås | 7–10 | 0/7/8/0 | 59 % | 47 % | 97 % | 16 % | 10/15 | lås hever målet på 9/15 |
| 5 Hånd | 7–10 | 0/0/7/8 | 49 % | 13 % | 57 % | 2 % | 4/15 | 15/15 |
| 6 Alt | 10–13 | 0/0/3/12 | 42 % | 13 % | 35 % | 0 % | 2/15 | hånden: 11/15 |

- Alle 90 mål er bekreftet som ekte minimum.
- «Grådig» velger trekket som gir flest like par, tilfeldig ved likhet. «Løser» betyr innenfor budsjettet.
- **Uten valg:** w1-03, 05, 08, 09 og 13. Bare ett førstetrekk endrer brettet, og tilfeldig spill når alltid målet.
- **Uten motstand:** w4-03. Tilfeldig spill løste det i alle forsøk.
- **Gode forbilder:** w4-05 (to korteste løsninger, krever både Roter og Speil), w4-13 (åtte), w5-04 (grådig løser 11 %) og w6-07 (grådig løste det aldri).
- **Svakt sluttbrett:** på w6-15 når grådig målet i 51 % av forsøkene. Ingen andre firetrekksbrett i verden 6 er over 15 %.
- **Største hopp:** verden 4 til 5. Grådig løser faller fra 97 % til 57 %.

## Tre spillere [V]
- **Nykommeren** løser brett 1 uten å lese. Gir seg trolig rundt w1-08/09, når samme brett kommer igjen.
- **Puslespilleren** er ferdig med Daglig på under ett minutt og finner oppskriften i verden 2. Gir seg i verden 3. Ekspedisjonen kunne holdt på vedkommende, men ligger under «Utfordringer».
- **Optimalisereren** får mest ut av verden 5–6. Gir seg etter tre stjerner, fordi det ikke finnes noe over målet.

## 6. Behold dette
- **Brettfolden:** par ligger rett over hverandre fra 7 brikker, så symmetrien kan leses direkte.
- **Første trekk:** introen lukkes når spilleren drar riktig, uten å kreve «Skjønner».
- **Lysende par** etter hvert trekk, og brikkekunsten.
- **Angre** uten straff i trekk, og Nullstill som kan angres.
- **Ekspedisjonen:** bindende trekk, stramt budsjett og nabobytte gir de tydeligste valgene i spillet.
- **Blitz:** stramt tempo, forståelig tap og «Én runde til».
- **Speilglimt** viser trekket, men lar spilleren utføre det.

## 7. Ikke vurdert
- Lyd og musikk er ikke hørt. Ekte mobil, varme, ytelse og berøringsfølelse er ikke testet.
- Ekspedisjonen ble spilt til rom 3 av 9. Reiseprøvene, Fri spilling og resten av Sticky ble ikke spilt.
- Senere verdener ble åpnet med `?level=`. Sluttskjermen og w5-03 brukte konstruert lagring.

**Spør ekte spillere:**
1. Etter verden 2: «Hvordan løser du et brett?» Beskriver de oppskriften?
2. Hva gjør de når de drar en brikke for langt?
3. Når slutter de å lese resultatskjermen?
4. Kan de forklare Speilglimt og «sterkt forsøk» etter ti brett?
5. Oppleves «Speil nøyaktig fire» som en gåte eller en vilkårlig regel?
