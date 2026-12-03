/**
 * `npm test`: draait elke test die op schijf staat, zonder lijst om bij te houden.
 *
 * ## Waarom dit bestaat
 *
 * Het testscript in `package.json` hield alle 112 testpaden op één regel van
 * 6000 tekens. Dat had twee gevolgen, en ze waren allebei duur.
 *
 * **De bouwlus kwam niet verder.** Elke tak die een test toevoegde veranderde
 * die ene regel, en `main` ook. Dus botste élke merge, altijd, op precies dat
 * punt. `ververs_werkbranch` in de lus archiveert een tak die niet meer merget
 * en begint opnieuw vanaf main — dertien keer tussen 28 oktober en 2 december.
 * De lus deed echt werk, elke ronde, en gooide het elke ronde weg; de volgende
 * ronde haalde het uit het archief en liep tegen hetzelfde conflict op.
 *
 * **En toen er één keer wél gemergd werd, viel er stil iets uit.** De tak hield
 * een oudere versie van die regel vast, dus misten `paymentLinks`,
 * `earningsCalendar` en `chokepointActivity` — 14 tests. De lus meldde "766 +
 * 139, nul fouten". Dat was waar, en het was een kleinere poort.
 *
 * ## Hoe het nu werkt
 *
 * Een test wordt gedraaid omdat hij bestaat, niet omdat hij in een lijst staat.
 * Dit script zoekt `src/**\/*.test.ts` op en verdeelt ze over twee runners:
 *
 *   - **tsx** voor alles. Dat is de snelle, en hij resolveert `next/headers`,
 *     waar de bundler-runner op afslaat.
 *   - **node + `scripts/bundler-resolve.mjs`** voor de paden in
 *     `scripts/tests-bundler.txt`. Die raken een servermodule (`server-only`,
 *     diepe `@/`-paden, imports zonder extensie) en laden niet onder tsx.
 *
 * Een nieuwe test raakt dus geen gedeeld bestand meer. Alleen een test die écht
 * de bundler nodig heeft krijgt één regel in dat tekstbestand, op een
 * alfabetische plek — en twee takken die daar los van elkaar iets aan
 * toevoegen gaan schoon samen.
 *
 * `scripts/verify-gate-complete.mjs` controleert dat die lijst niet verrot en
 * dat er niets buiten de poort valt.
 *
 * Run: node scripts/run-tests.mjs   (of: npm test)
 * Eén bestand: npx tsx --test <pad>
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const BUNDLER_LIJST = "scripts/tests-bundler.txt";

function loopDoor(map, uit = []) {
  for (const naam of readdirSync(map)) {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) loopDoor(pad, uit);
    else uit.push(pad);
  }
  return uit;
}

const alleTests = loopDoor("src")
  .filter((p) => /\.test\.tsx?$/.test(p))
  .sort();

// Zonder dit slaagt `npm test` zodra het zoeken stilletjes stukgaat: nul
// bestanden is nul fouten, en dat ziet eruit als groen. Dat is exact de fout
// die dit script moet uitsluiten, dus hij mag er niet zelf in vallen.
if (alleTests.length < 80) {
  console.error(
    `run-tests: maar ${alleTests.length} testbestanden onder src/ gevonden. ` +
      `Dat is te weinig om te kloppen — er is iets mis met het zoeken, niet met de tests.`,
  );
  process.exit(1);
}

const bundlerPaden = existsSync(BUNDLER_LIJST)
  ? readFileSync(BUNDLER_LIJST, "utf8")
      .split("\n")
      .map((r) => r.trim())
      .filter((r) => r && !r.startsWith("#"))
  : [];

const onbekend = bundlerPaden.filter((p) => !alleTests.includes(p));
if (onbekend.length) {
  console.error(
    `run-tests: ${BUNDLER_LIJST} noemt bestanden die niet bestaan:\n  ${onbekend.join("\n  ")}\n` +
      `Haal ze eruit — een lijst die niet meer klopt is hoe zo'n verdeling stil doodgaat.`,
  );
  process.exit(1);
}

const bundlerSet = new Set(bundlerPaden);
const tsxPaden = alleTests.filter((p) => !bundlerSet.has(p));

const rondes = [
  { naam: "tsx", cmd: "npx", args: ["tsx", "--test", ...tsxPaden], paden: tsxPaden },
  {
    naam: "node + bundler-resolve",
    cmd: "node",
    args: ["--import", "./scripts/bundler-resolve.mjs", "--test", ...bundlerPaden],
    paden: bundlerPaden,
  },
];

let mislukt = 0;
for (const ronde of rondes) {
  if (ronde.paden.length === 0) continue;
  console.log(`\n--- ${ronde.naam}: ${ronde.paden.length} bestanden ---`);
  const r = spawnSync(ronde.cmd, ronde.args, { stdio: "inherit" });
  if (r.status !== 0) mislukt += 1;
}

console.log(
  `\nrun-tests: ${alleTests.length} testbestanden gevonden — ` +
    `${tsxPaden.length} via tsx, ${bundlerPaden.length} via de bundler-runner.`,
);
process.exit(mislukt === 0 ? 0 : 1);
