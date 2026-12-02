# Handoff — 2 december 2026

Eén sessie, twee repo's. Geschreven om twee vragen te kunnen beantwoorden
zonder het gesprek erbij: **wat is er veranderd en waarom**, en **wat staat er
nog open**.

Dit is géén startpagina voor een nieuwe sessie — daarvoor is
`docs/OPEN-TAKEN-2026-12-02.md`. Daar staat wie Luka is, wat de regels zijn en
welke taken er liggen. Die is om 17:53 geschreven en weet dus niet wat er na
dat moment gebeurd is; de poortregels daarin zijn hieronder gecorrigeerd.

---

## Wat er in één zin gebeurd is

Dezelfde fout stond vandaag **vier keer** in deze twee repo's, en alle vier
keer zag hij eruit als succes. Het grootste deel van deze sessie is niet die
vier gevallen repareren, maar de vorm weghalen waardoor het niet opvalt.

| Waar | Wat het meldde | Wat het was |
|---|---|---|
| `npm run verify` (Companion) | checks die langskwamen | stierf bij stap 12 van 57 → **46 checks liepen niet** |
| De bouwlus (Companion) | "766 + 139 tests, nul fouten" | 14 tests waren stil uit het testscript gevallen |
| Apply Supabase Migrations | **geslaagd**, dertien keer | sloeg het toepassen over en paste nooit iets toe |
| `npm run lint` (Core) | acht regels in beeld | er zijn er tien; de poort kapt af op acht |

**Een poort die krimpt is niet te onderscheiden van een poort die slaagt.** Dat
is de rode draad. Ik viel er zelf ook in: ik rapporteerde "154 checks" terwijl
die keten op exit 1 stond, omdat `npm run verify | grep …` de exitcode van de
grep teruggeeft en niet die van npm. Meet per stap, en meet de exitcode.

---

## AXE Companion — `Ldezeeuw445/AXE-COMPANION-OS-`, branch `main`

Live gemeten na elke push via `curl -s https://www.axecompanion.com/api/debug/build`.
Pushen naar `main` is hier deployen (VPS-cron, ~5 min; vandaag gemiddeld 4–12
minuten van push tot live).

### `7d7a44b` + `8ea80ec` — de migratie-workflow loog

De workflow `Apply Supabase Migrations` meldde zich dertien keer geslaagd en
heeft **nooit een migratie toegepast**. Gemeten: de laatste geslaagde run
(3 juli) sloeg `Link project` en `Apply migrations` over en draaide alleen de
skip-notice — en de job was groen. Dat verklaart waarom alles met de hand
moest, en dat begon ver vóór de accountlock van september.

Die skip faalt nu, en zegt wélke van de drie secrets ontbreekt (namen, nooit
waarden).

### `f8b3a6c` — het werk van de bouwlus gered (was PR #239)

PR #239 ging om 14:10 dicht zonder merge en `axe-agent` werd teruggezet op
main. Het werk stond nog op `axe-agent-archief-20261202-1410` (`af43084`): 19
bestanden, 1165 regels, vooral nieuwe tests. Nagekeken en samengevoegd op de
main van dat moment.

**Het conflict dat hier de reden van bestaan was:** `package.json` hield het
hele testscript op één regel van 4320 tekens. De tak was van vóór #237 en #240,
dus miste zijn versie van die regel drie testbestanden die inmiddels op main
stonden — `billing/paymentLinks`, `market/earningsCalendar`,
`intel/chokepointActivity`, samen **14 tests**. Git conflicteert erop, dus stil
gaat het niet; maar wie dat oplost met "neem die van de tak" verliest de tests
van de betaallinks en de earnings-kalender zonder dat iets dat zegt. De commit
van de lus beweerde juist dat hij ze had laten staan.

Opgelost als vereniging, machinaal gecontroleerd: 112 testbestanden, nul
dubbel, nul gemist.

Wat ik aan de inhoud heb nagelopen in plaats van aangenomen — en wat dus
vertrouwd kan worden:

- De geschrapte check in `verify-proactive-notices.mjs` was een regex op
  broncode; er staan zes tests in de plaats die de code écht uitvoeren,
  inclusief de overgang (`announce` dispatcht nu onder `feed:<key>`, en één
  test dekt de claims die nog onder de oude sleutel staan).
- De sleutels kloppen aan beide kanten: `announce` zoekt met
  `normalizeEventKey`, `dispatch.ts:67` normaliseert vóór opslaan.
- De rechtenverhoging in `saveAccount` (service-role in plaats van de client
  van de trader) is gesloten: `getAccount` filtert expliciet op `user_id`
  náást RLS, en de patch schrijft vier kolommen zonder `user_id`, dus een
  account is niet naar een andere gebruiker te verplaatsen. Een test houdt de
  volgorde vast: select, dán update; bij een vreemd id alleen select.
- De aangepaste bestaande tests zijn **versterkingen**, geen versoepelingen.

**Gedragswijziging om te weten:** een melding die in de feed stond maar waarvan
de push mislukte, wordt bij de volgende watcher-ronde opnieuw geprobeerd —
alleen als vaststaat dat géén toestel hem kreeg. Is de afleverlijst
onbereikbaar, dan gaat er niets. De kant waarop het fout kan gaan is dus "je
mist een melding", niet "je krijgt hem twee keer".

### `2602e27` — de poort kan niet meer stil krimpen

Drie nieuwe bestanden, en de twee lange regels in `package.json` zijn weg:

| Bestand | Wat het doet | Regel in package.json |
|---|---|---|
| `scripts/run-tests.mjs` | een test draait omdat hij bestaat (glob over `src/**/*.test.ts`) | 4320 tekens → 26 |
| `scripts/verify-all.mjs` | draait **alle** checks, ook als er een omvalt, met niet-nul exitcode | 2418 tekens → 27 |
| `scripts/verify-gate-complete.mjs` | de ratel: valt om als die lijsten terugkomen | draait als eerste |

Alleen een test die de bundler-resolver echt nodig heeft krijgt een regel in
`scripts/tests-bundler.txt` — alfabetisch, één pad per regel, zodat twee takken
die daar los van elkaar iets aan toevoegen schoon samengaan. Dat is de kern:
**een nieuwe test raakt geen gedeeld bestand meer**, dus de merge botst niet
meer, dus de bouwlus draait niet meer rond.

Ook gerepareerd: `verify-pr131-paper-cases.mjs` viel om op een verouderde
check. PR #238 verplaatste de auth van de close-route naar
`userSupabaseFromRequest`; de check zocht op de letterlijke tekst `getUser()`.
De check toetst nu de eigenschap — de route haalt zijn gebruiker via een pad
dat écht authenticeert (en de helper doet dat ook werkelijk), en filtert op
`user_id`. Elke kale `assert.ok` heeft een melding gekregen; "false == true"
vertelde niets.

**Mutatie-getoetst:** twaalf mutaties op de drie nieuwe checks, twaalf keer
omgevallen, inclusief het echte geval van vanmorgen (de `package.json` van de
bouwlus met die drie bestanden eruit) en het weghalen van de eigendomsfilter op
de close-route. Twee keer scoorde ik mijn eigen mutatie fout — mijn verwachte
zoektekst klopte niet, het script wel. Dat staat erbij omdat het de les is: een
mutatietest die je fout scoort is net zo waardeloos als geen mutatietest.

### `ce9472b` — vijf punten van Luka's lijst af

De lijst "openstaand dat alleen jij kunt" in `docs/HANDOFF-PER-APP.md` ging van
11 naar 9.

- **L13.1 af** — Cloudflare-connector staat er en is gebruikt.
- **L13.3 gecorrigeerd** — de regel zei dat tradingosapp.com via tunnel
  `MacMini-Ollama-SSDExtern` loopt. Niet meer: die tunnel staat `down` met 0
  verbindingen en de site geeft toch 200, want hij staat op een `AAAA 100::`
  achter de proxy — het adres dat Cloudflare gebruikt als een Worker de
  hostname bedient. Bij een storing stuurde die regel je de verkeerde kant op.
- **L18.5 van een vraag een lijst** — zes tunnels, en per tunnel wat er volgens
  DNS heen wijst. Alleen `mt5-bridge` leeft (4 verbindingen). Drie tunnels
  hebben aantoonbaar níets dat erheen wijst en liggen er maanden uit. `hq-os`
  ligt eruit sinds 10 juni terwijl er vijf namen naar wijzen:
  `api`/`ai`/`axehq`/`monitor`/`trade`.axeheadquarters.com geven alle vijf
  **HTTP 530**. In geen van beide repo's staat code die ernaar wijst.
- **L15.3 kleiner** — dat zijn precies die vijf namen. Geen DNS-werk meer
  nodig; wat ontbreekt is `cloudflared` dat weer draait.
- **L1.6 besloten: laten staan** — 194 anonieme accounts, nul met e-mail, nul
  die in 30 dagen nog inlogde, de laatste van 28 oktober (de verzameling kan
  niet meer groeien), 208 lege broker-rijen met nul trades en nul posities, en
  nergens een aantal in de app dat uit `auth.users` komt. Wissen is onomkeerbaar
  en levert niets meetbaars op.
- **L19.8 nagekeken** — het vervelende deel is al gebouwd. `alertAutoTrade.ts`
  vraagt de vier poorten op één plek en de feed noemt wélke schakelaar in de weg
  staat, met een link erheen. Wat rest is een ontwerpkeuze over het scherm.
- **L7.6 terug op `[~]`** — dat vinkje leunde op werk in trading-os-app, en de
  regel hier is dat `[x]` live én bewezen betekent.

Plus een nieuwe sectie **4b in `docs/VOOR-LUKA.md`**: de Supabase
beveiligingslijst nagemeten. Zeven meldingen, 323 gevallen, en **geen ervan is
een gat** — met per melding waarom. Dat staat er zodat die lijst niet elke keer
opnieuw aan iemand trekt.

---

## AXE CORE — `Ldezeeuw445/AXE-CORE-`, branch `orchestrator`

Let op: er zijn vandaag veel Core-commits van andere sessies en van de Macs
(browser-tab, overlay, face unlock, algo-lus). **Deze vier zijn van deze
sessie:**

### `e5142b1f` + `64f5c20d` — lintpoort van 14 naar 8 nieuw

Zes vondsten weg, allemaal zonder draaiende app te bewijzen: de lazy
initialiser in `GeldSlot`, een ongebruikt type in `KeysPerAppSection`,
`usageTekst` en `zelfReden` naar eigen bestanden (een componentbestand dat ook
iets anders exporteert kost de hele map zijn fast refresh), het `= null` in
`charts.ts`, en een gedocumenteerde `eslint-disable` voor de valse melding in
`ModelStatusWidget`.

Twee dingen die een volgende sessie tijd schelen:

- In `charts.ts` had mijn eigen eerdere notitie het **fout**: ik schreef dat de
  typecheck zou klagen over gebruik-vóór-toekenning. Dat doet hij niet, `try`
  en `catch` zetten `problem` beide. Gemeten, en de notitie is gecorrigeerd.
- De `eslint-disable` voor `react-hooks/static-components` hoort op de
  **JSX-regel**, niet op de `const` erboven — en in JSX moet het
  `{/* eslint-disable-next-line … */}` zijn. Een disable op de verkeerde regel
  doet niets en levert zelf een "unused directive" op.

### `369164e4` — de tredmolen van de bouwlus

Dertien archieftakken op axe-companion, van 28 oktober tot 2 december. Elke
ronde bouwde echt werk, botste op de merge, werd gearchiveerd en begon opnieuw
vanaf main; de ronde daarna haalde het uit het archief, bouwde verder, en botste
weer. Vijf weken hetzelfde werk, en de PR's gingen dicht zonder merge.

De oorzaak zat in Companion (`package.json`, hierboven). De lus zelf zei elke
ronde alleen "port het over" — precies het antwoord dat het rondje in stand
houdt. Vanaf drie archieven (`TREDMOLEN_DREMPEL`) zegt het prompt iets anders:
zoek eerst uit wát er botst, ruim die oorzaak op als eerste taak, en kun je dat
niet, zeg dan expliciet dat de lus zich vastdraait en waarop. Nieuw:
`archief_aantal()`, want `archieven()` geeft met opzet maar de nieuwste twee.
De planner logt het ook als warning.

48 tests groen (was 47), en de nieuwe test valt om tegen alle drie de manieren
waarop dit stil had kunnen blijven.

### `71c6fd10` — meetlat op 10, en de poort kapt af

De meetlat in `AGENTS.md` zei 8 nieuw; gemeten zijn het 10. De twee erbij komen
uit een andere sessie (`FloatPaneel.tsx:84` en `algoLoopService.test.ts:5`).

**En iets om te weten bij het lezen van die poort:** hij drukt maximaal acht
regels af (`REGELS_MAX` in `scripts/eslint-gate.mjs`). Staat er "10 nieuw" en
zie je acht regels, dan zijn er twee die je niet te zien krijgt. Tel het getal,
niet de regels.

---

## De poort, zoals hij nu echt is

**Dit corrigeert regel 29 van `docs/OPEN-TAKEN-2026-12-02.md`**, die `npm run
verify` niet noemt. Dat was tot vandaag begrijpelijk — die keten deed feitelijk
niets na stap 12 — maar nu is het de grootste van de vier.

```bash
# AXE Companion, in deze volgorde:
npm run typecheck     # 0 fouten
npm run lint          # 0 (eslint --max-warnings=0)
npm run verify        # 57 van 57 checks, 883 losse checks, 0 rood
npm test              # 920 tests (781 via tsx + 139 via de bundler-runner), 112 bestanden
npx next build        # zoals OPEN-TAKEN zegt, voor een zichtbare wijziging
```

Meet de **exitcode per stap**. Niet `npm run verify | grep …`: dan lees je de
exitcode van de grep. Zo heb ik zelf een rode keten als groen gerapporteerd.

```bash
# AXE CORE:
npx tsc --noEmit           # 0
npm run typecheck          # 0 (beide configuraties)
npx vitest run             # 4054 tests, 551 bestanden
npm run lint               # staat rood op 10 nieuw / 462 bekend — dat is niet jouw schuld
```

De acht van de eerste groep in `AGENTS.md` zijn hetzelfde soort werk: iemand met
de app open, in één ronde. Ze veranderen wát je ziet tijdens het laden, en de
Core-suite draait zonder browser.

---

## Wat open staat en alleen Luka kan

In deze volgorde, want de eerste zet vier dingen in één keer terug.

1. **GitHub billing.** Woordelijk van GitHub, via de check-run-annotatie:
   *"The job was not started because your account is locked due to a billing
   issue."* Niet de secrets, niet de minuten (de repo is **publiek**), geen
   uitgezette Actions. Het account zit op slot. Dit blokkeert: Companion's
   migraties, de MetaApi-streamer, de edge functions **én** Core's
   Tauri-builds — Core heeft 100 runs, 100 keer mislukt, de nieuwste zonder
   starttijd. Te lezen met:
   ```bash
   SHA=$(gh api repos/Ldezeeuw445/AXE-COMPANION-OS-/actions/runs/<run>/ --jq .head_sha)
   ID=$(gh api repos/Ldezeeuw445/AXE-COMPANION-OS-/commits/$SHA/check-runs --jq '.check_runs[0].id')
   gh api repos/Ldezeeuw445/AXE-COMPANION-OS-/check-runs/$ID/annotations
   ```
2. **`hq-os` aanzetten** op de machine met Core's backend → L15.3 en de helft
   van L18.5 klaar zonder dat er iets gebouwd hoeft te worden.
3. **Eén "ja"** op het weggooien van de drie dode tunnels (`ollama-axe`,
   `ollama-axecompanion`, `tunnel to the world`), of een "laat maar".
4. **Leaked-password-protection** aan in Supabase → Authentication → Policies.
   Die instelling zit niet in de connector die deze sessie had.

Verder blijven staan: 4.5 (bottom dock op de PWA), L2.1 (echte testaankoop),
L2.2 (wie `founder` mag houden), L7.5c (`ALPHAVANTAGE_API_KEY`), L8.9 (de bron
van Trading OS), L18.4 (`OLLAMA_BASIC_AUTH`), L19.8 (het ontwerp), plus Railway
`WORKER_URL` / `STREAMER_SECRET`.

---

## Wat bewust níet gedaan is

Dit staat er zodat niemand denkt dat het vergeten is.

- **Geen tunnel, DNS-record of account gewist.** Onomkeerbaar, en `hq-os` met
  zijn vijf namen is precies wat Core's backend wil — dat weggooien zou werk
  weggooien dat nog nodig is.
- **Geen schrijftest op de database.** De leeskant bewijst dat RLS zonder
  policy weigert; schrijven zou in de echte database zijn.
- **De Core-lintvondst `algoLoopService.test.ts:5` niet gerepareerd.** De
  parameter is al onderstreept, dus de regel mist `argsIgnorePattern: '^_'`.
  Dat is een config-wijziging die de hele repo raakt en de basis mogelijk laat
  krimpen — die hoort apart gemeten te worden, niet tussendoor meegenomen.
- **Twee restanttakken staan er nog**: `merge/axe-agent-239` en
  `fix/migratie-skip-faalt`, beide inhoudelijk gelijk aan main. Deze sessie mag
  via de proxy geen refs verwijderen; twee klikken op github.com → branches.

---

## Stand bij het afsluiten

| | |
|---|---|
| Companion | `ce9472b` **live** op axecompanion.com, gemeten via `/api/debug/build` |
| Core | `71c6fd10` op `orchestrator` |
| Companion-poort | typecheck 0, lint 0, verify 0 (57/57, 883 checks), test 0 (920) |
| Core-poort | tsc 0, vitest 4054 groen, lint 10 nieuw / 462 bekend |
| Werkmappen | beide schoon, niets ongepusht |
| Hostnames | axecompanion.com 200, tradingosapp.com 200, axeheadquarters.com 200 |
