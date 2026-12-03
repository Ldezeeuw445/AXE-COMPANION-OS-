/**
 * Geen test en geen check die stil buiten de poort valt.
 *
 * ## Waarom dit bestaat
 *
 * Op 2 december stond dezelfde fout drie keer in deze repo, en alle drie keer
 * zag hij eruit als succes:
 *
 *  1. De bouwlus takte af van een oudere `main` en hield daarmee een oudere
 *     versie van het testscript vast. Toen die tak werd samengevoegd misten er
 *     drie testbestanden — `billing/paymentLinks`, `market/earningsCalendar` en
 *     `intel/chokepointActivity`, samen 14 tests. De lus meldde zelf "766 + 139
 *     tests, nul fouten". Dat was waar. Het was alleen een kleinere poort, en
 *     een kleinere poort is niet te onderscheiden van een poort die slaagt.
 *  2. `verify-tier-gates.mjs` viel om na 91 van 876 checks, dus liep 90% van de
 *     keten maanden niet, over vijf merges heen.
 *  3. De migratie-workflow sloeg "Link project" en "Apply migrations" over en
 *     meldde zich **geslaagd** — dertien keer, zonder ooit een migratie toe te
 *     passen.
 *
 * Drie keer dezelfde vorm: het aantal zakt, en niemand kijkt naar het aantal,
 * want groen is groen. Een testbestand dat niet meer gedraaid wordt is erger
 * dan een testbestand dat faalt.
 *
 * ## Wat hier gecontroleerd wordt
 *
 * Niet of de tests slagen — dat doet `npm test`. Hier gaat het puur over de
 * koppeling: ligt er iets op schijf dat door niets wordt aangeroepen, of wijst
 * een aanroep naar iets dat niet meer bestaat.
 *
 * Deze check hoort vooraan in `npm run verify`, zodat een weggevallen bestand
 * het eerste is wat je hoort en niet het laatste.
 *
 * Run: node scripts/verify-gate-complete.mjs
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const scripts = pkg.scripts ?? {};
const testScript = scripts.test ?? "";
const alleScripts = Object.values(scripts).join(" && ");

/**
 * Wat bewust buiten de poort staat, gelezen uit `verify-all.mjs`.
 *
 * Niet hier opnieuw opgeschreven. Die lijst stond even op twee plekken, en twee
 * lijsten die hetzelfde horen te zeggen lopen uit elkaar — dan weet niemand meer
 * welke de echte is. `verify-all.mjs` is degene die de checks draait, dus daar
 * hoort te staan welke hij overslaat; hier wordt alleen nagekeken of die lijst
 * nog klopt.
 *
 * De reden per regel is geen opsmuk: zonder reden wordt het de lijst waarop je
 * iets zet zodra het in de weg zit, en dan is deze check binnen een maand net
 * zo stil als de poort die hij moet beschermen.
 */
const verifyAllBron = readFileSync("scripts/verify-all.mjs", "utf8");
const BUITEN_DE_POORT = Object.fromEntries(
  [...verifyAllBron.matchAll(/"(verify-[\w-]+\.mjs)":\s*\{([^}]*)\}/gs)]
    .map(([, naam, blok]) => [naam, blok])
    .filter(([, blok]) => /runner:\s*"overslaan"/.test(blok))
    .map(([naam, blok]) => [
      `scripts/${naam}`,
      (blok.match(/reden:\s*([\s\S]*?),?\s*$/)?.[1] ?? "").replace(/["'+\s]+/g, " ").trim(),
    ]),
);

function loopDoor(map, uit = []) {
  for (const naam of readdirSync(map)) {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) loopDoor(pad, uit);
    else uit.push(pad);
  }
  return uit;
}

const inSrc = loopDoor("src");
const testBestanden = inSrc.filter((p) => /\.test\.tsx?$/.test(p)).sort();

/** Testpaden die in package.json zelf staan. Dat horen er nul te zijn. */
const inPackageJson = testScript.match(/\S+\.test\.tsx?/g) ?? [];

const BUNDLER_LIJST = "scripts/tests-bundler.txt";
const bundlerPaden = existsSync(BUNDLER_LIJST)
  ? readFileSync(BUNDLER_LIJST, "utf8")
      .split("\n")
      .map((r) => r.trim())
      .filter((r) => r && !r.startsWith("#"))
  : [];

const verifyScripts = readdirSync("scripts")
  .filter((n) => /^verify-.*\.mjs$/.test(n))
  .map((n) => `scripts/${n}`)
  .sort();

let passed = 0;
function check(naam, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${naam}`);
}

console.log("de poort is compleet");

check("er is iets gevonden om tegen te toetsen", () => {
  // Zonder dit slaagt deze hele check zodra het zoeken stilletjes stukgaat:
  // nul bestanden op schijf betekent nul verschillen, en dat ziet eruit als
  // "in orde". Precies de fout die dit script moet vangen, in het script zelf.
  assert.ok(
    testBestanden.length > 80,
    `maar ${testBestanden.length} testbestanden onder src/ gevonden — leest deze check de repo wel?`,
  );
  assert.ok(
    verifyScripts.length > 40,
    `maar ${verifyScripts.length} verify-scripts gevonden — leest deze check scripts/ wel?`,
  );
  assert.ok(bundlerPaden.length > 5, `${BUNDLER_LIJST} is onverwacht leeg of ontbreekt`);
});

check("npm test vindt de tests zelf en houdt geen lijst bij", () => {
  // Dit is de ratel. De lijst in package.json was 4320 tekens op één regel, en
  // dat is waarom elke merge van de bouwlus botste: twee takken die allebei een
  // test toevoegen raken diezelfde regel. Dertien keer archiveren en opnieuw
  // beginnen kwam hier vandaan. Komt die lijst terug, komt de tredmolen terug.
  assert.ok(
    testScript.includes("run-tests.mjs"),
    `het "test"-script hoort scripts/run-tests.mjs aan te roepen, maar zegt: ${testScript}`,
  );
  assert.deepEqual(
    inPackageJson,
    [],
    `er staan weer testpaden in package.json (${inPackageJson.length}). ` +
      `Een test wordt gedraaid omdat hij bestaat; een test die de bundler-runner nodig heeft ` +
      `krijgt één regel in ${BUNDLER_LIJST}.`,
  );
});

check("de bundler-lijst noemt alleen bestanden die bestaan", () => {
  const weg = bundlerPaden.filter((p) => !existsSync(p));
  assert.deepEqual(
    weg,
    [],
    `${BUNDLER_LIJST} noemt bestanden die niet bestaan: ${weg.join(", ")}. ` +
      `Haal ze eruit — zo'n lijst gaat stil dood als hij niet meer klopt.`,
  );
  const dubbel = [...new Set(bundlerPaden.filter((p, i) => bundlerPaden.indexOf(p) !== i))];
  assert.deepEqual(dubbel, [], `staat twee keer in ${BUNDLER_LIJST}: ${dubbel.join(", ")}`);
  const ongesorteerd = [...bundlerPaden].sort().join("\n") !== bundlerPaden.join("\n");
  assert.ok(
    !ongesorteerd,
    `${BUNDLER_LIJST} staat niet alfabetisch. Dat is geen smaak: op een gesorteerde lijst ` +
      `landen twee takken die er los van elkaar iets aan toevoegen op verschillende regels, ` +
      `en gaan ze schoon samen.`,
  );
});

check("npm run verify vindt de checks zelf en houdt geen lijst bij", () => {
  // Tweede ratel, met dezelfde reden als die bij npm test. Het verify-script
  // was 57 stappen op één regel van 2418 tekens, aan elkaar met `&&`. Dat gaf
  // twee problemen: een rode stap zette de 45 erna uit (dat gebeurde echt, bij
  // verify-pr131-paper-cases, en eerder bij verify-tier-gates), en die ene
  // regel botste bij elke tak die een check toevoegde.
  const verifyScript = scripts.verify ?? "";
  assert.ok(
    verifyScript.includes("verify-all.mjs"),
    `het "verify"-script hoort scripts/verify-all.mjs aan te roepen, maar zegt: ${verifyScript}`,
  );
  const genoemd = [...new Set(verifyScript.match(/verify-[\w-]+\.mjs/g) ?? [])].filter(
    (n) => n !== "verify-all.mjs",
  );
  assert.deepEqual(
    genoemd,
    [],
    `er staan weer losse checks in het verify-script van package.json: ${genoemd.join(", ")}. ` +
      `Een check draait omdat het bestand bestaat; verify-all.mjs zoekt ze op en draait ze allemaal, ` +
      `ook als er een omvalt.`,
  );
});

check("verify-all draait alles en stopt niet bij de eerste rode", () => {
  // Zonder dit is de ratel hierboven leeg: verify-all.mjs zou alles kunnen
  // aanroepen en tóch bij de eerste mislukking kunnen stoppen, en dan zijn we
  // terug waar we begonnen.
  const bron = readFileSync("scripts/verify-all.mjs", "utf8");
  assert.ok(
    /rood\.push\(/.test(bron),
    "verify-all.mjs houdt geen lijst van rode checks bij — stopt hij bij de eerste?",
  );
  assert.ok(
    /process\.exit\(1\)/.test(bron),
    "verify-all.mjs geeft geen niet-nul exitcode terug bij een rode check",
  );
  assert.ok(
    !/\bbreak\b|\bprocess\.exit\(1\);?\s*\n\s*\}\s*\n\s*(?:const|let) .*spawnSync/s.test(
      bron.slice(bron.indexOf("for (const naam of volgorde)")),
    ),
    "verify-all.mjs lijkt de lus af te breken bij een rode check",
  );
});

check("de uitzonderingslijst is niet verouderd", () => {
  const verdwenen = Object.keys(BUITEN_DE_POORT).filter((p) => !existsSync(p));
  assert.deepEqual(
    verdwenen,
    [],
    `BUITEN_DE_POORT noemt bestanden die niet meer bestaan: ${verdwenen.join(", ")}. ` +
      `Haal ze eruit — een lijst die niet meer klopt is hoe deze check stil doodgaat.`,
  );
  const zonderReden = Object.entries(BUITEN_DE_POORT)
    .filter(([, reden]) => !reden || reden.trim().length < 20)
    .map(([pad]) => pad);
  assert.deepEqual(
    zonderReden,
    [],
    `deze uitzonderingen hebben geen echte reden: ${zonderReden.join(", ")}`,
  );
});

check("deze check draait zelf mee, en als eerste", () => {
  // Anders is dit het volgende losse script, en dan hebben we het probleem
  // opgelost met iets dat er zelf aan meedoet. Sinds verify-all.mjs de checks
  // opzoekt is "staat hij in package.json" de verkeerde vraag: de vraag is of
  // verify-all hem oppakt en niet overslaat.
  const bron = readFileSync("scripts/verify-all.mjs", "utf8");
  assert.ok(
    verifyScripts.includes("scripts/verify-gate-complete.mjs"),
    "verify-gate-complete.mjs valt niet onder het patroon dat verify-all.mjs zoekt",
  );
  assert.ok(
    /const GATE = "verify-gate-complete\.mjs"/.test(bron) && /volgorde = \[/.test(bron),
    "verify-all.mjs zet deze check niet meer vooraan — dan zie je een weggevallen test als laatste",
  );
  assert.ok(
    !/"verify-gate-complete\.mjs":\s*\{[^}]*runner:\s*"overslaan"/s.test(bron),
    "verify-all.mjs slaat deze check over",
  );
});

console.log("");
console.log(`${passed} checks passed`);
console.log(
  `  ${testBestanden.length} testbestanden (${bundlerPaden.length} via de bundler-runner), ` +
    `${verifyScripts.length} verify-scripts, ` +
    `${Object.keys(BUITEN_DE_POORT).length} met reden buiten de poort`,
);
