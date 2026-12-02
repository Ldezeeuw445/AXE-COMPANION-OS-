/**
 * `npm run verify`: draait élke check, en verzwijgt geen enkele mislukking.
 *
 * ## Waarom dit bestaat
 *
 * Het verify-script was een keten van 57 stappen met `&&` ertussen. Daar zitten
 * twee fouten in, en ze hebben hier allebei maanden gekost.
 *
 * **Eén rode stap zet de rest uit.** Op 2 december viel `verify-pr131-paper-
 * cases.mjs` om op stap 12, dus liepen stap 13 tot 57 niet — 45 checks, stil.
 * Onafhankelijk gemeten waren die 45 allemaal groen; er was dus niets stuk,
 * er werd alleen niets meer gecontroleerd. Precies hetzelfde gebeurde eerder
 * met `verify-tier-gates.mjs`, dat omviel na 91 van 876 checks en daarmee 90%
 * van de suite uitzette over vijf merges heen.
 *
 * En het viel niet op, want `npm run verify | grep ...` laat de exitcode van de
 * grep zien, niet die van npm. Wie zo kijkt ziet checks langskomen en leest dat
 * als "het is groen".
 *
 * **En de lijst zelf was een gedeelde regel.** 57 stappen op één regel in
 * `package.json` is een regel die elke tak aanraakt die een check toevoegt —
 * dezelfde reden dat de bouwlus dertien keer op een merge-conflict stukliep
 * (zie `scripts/run-tests.mjs`). En een check op schijf die niemand in die
 * regel zette, draaide nooit.
 *
 * ## Hoe het nu werkt
 *
 * Een check draait omdat het bestand bestaat. Dit script zoekt
 * `scripts/verify-*.mjs` op, draait ze allemaal — ook als er een omvalt — en
 * geeft aan het eind één overzicht met wat er rood was. De exitcode is niet-nul
 * als er iets rood was, zodat het in een poort niet te missen is.
 *
 * `scripts/verify-gate-complete.mjs` controleert dat deze opzet blijft staan.
 *
 * Run: node scripts/verify-all.mjs   (of: npm run verify)
 * Eén check: npx tsx scripts/verify-<naam>.mjs
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

/**
 * Checks die een eigen runner of een draaiende app nodig hebben.
 *
 * Met reden erbij, en een reden die iets zegt. Zonder dat wordt dit de lijst
 * waarop je iets zet zodra het in de weg zit, en dan is deze opzet net zo stil
 * als de keten die hij vervangt.
 */
const BIJZONDER = {
  "verify-partial-close.mjs": {
    runner: "bundler",
    reden: "importeert een servermodule en laadt niet onder tsx",
  },
  "verify-chart-session.mjs": {
    runner: "overslaan",
    reden:
      "praat met een draaiende dev-server op CHART_VERIFY_BASE (standaard 127.0.0.1:5000); " +
      "handmatig draaien",
  },
};

const ZELF = "verify-all.mjs";
const GATE = "verify-gate-complete.mjs";

const alleChecks = readdirSync("scripts")
  .filter((n) => /^verify-.*\.mjs$/.test(n) && n !== ZELF)
  .sort();

// Zonder dit slaagt de hele poort zodra het zoeken stilletjes stukgaat: nul
// checks is nul mislukkingen, en dat ziet eruit als groen. Dat is exact de
// fout die dit script moet uitsluiten.
if (alleChecks.length < 40) {
  console.error(
    `verify-all: maar ${alleChecks.length} checks gevonden in scripts/. ` +
      `Dat is te weinig om te kloppen — er is iets mis met het zoeken, niet met de checks.`,
  );
  process.exit(1);
}

const verdwenen = Object.keys(BIJZONDER).filter((n) => !alleChecks.includes(n));
if (verdwenen.length) {
  console.error(
    `verify-all: BIJZONDER noemt checks die niet bestaan: ${verdwenen.join(", ")}. ` +
      `Haal ze eruit — een lijst die niet meer klopt is hoe zo'n opzet stil doodgaat.`,
  );
  process.exit(1);
}

function opdracht(naam) {
  const bijzonder = BIJZONDER[naam];
  if (bijzonder?.runner === "bundler") {
    return { cmd: "node", args: ["--import", "./scripts/bundler-resolve.mjs", `scripts/${naam}`] };
  }
  return { cmd: "npx", args: ["tsx", `scripts/${naam}`] };
}

// De poortcheck eerst: valt er een testbestand of een check buiten de poort,
// dan hoor je dat voordat je naar 57 uitslagen zit te kijken.
const volgorde = [
  ...alleChecks.filter((n) => n === GATE),
  ...alleChecks.filter((n) => n !== GATE),
];

const rood = [];
const overgeslagen = [];

for (const naam of volgorde) {
  if (BIJZONDER[naam]?.runner === "overslaan") {
    overgeslagen.push(naam);
    continue;
  }
  const { cmd, args } = opdracht(naam);
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  const uit = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (r.status === 0) {
    const n = (uit.match(/^ {2}ok {2}/gm) ?? []).length;
    console.log(`  ok    ${naam}${n ? ` (${n})` : ""}`);
    continue;
  }
  const regel =
    uit.split("\n").find((l) => l.includes("AssertionError") || l.includes("Error:")) ??
    "(geen melding)";
  console.log(`  ROOD  ${naam}\n          ${regel.trim().slice(0, 200)}`);
  rood.push({ naam, uit });
}

console.log("");
if (overgeslagen.length) {
  for (const naam of overgeslagen) {
    console.log(`overgeslagen: ${naam} — ${BIJZONDER[naam].reden}`);
  }
}

if (rood.length === 0) {
  console.log(`${volgorde.length - overgeslagen.length} checks groen, 0 rood.`);
  process.exit(0);
}

// De volle uitvoer van wat rood was, pas hier: anders moet je door 56 groene
// scripts heen scrollen om te zien wat er mis is.
for (const { naam, uit } of rood) {
  console.log(`\n=== ${naam} ===`);
  console.log(uit.trimEnd());
}
console.log(
  `\n${rood.length} van ${volgorde.length - overgeslagen.length} checks rood: ` +
    rood.map((r) => r.naam).join(", "),
);
process.exit(1);
