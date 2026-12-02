/**
 * De hero: AXE Companion's eigen mist, over de hele hero.
 *
 * Luka, 2 december 2026: de hero moet gevuld zijn met rook, met een eigen
 * identiteit (geen kopie van huly), en onder de muis wijkt de rook en zie je
 * de app. Eén neutrale grijze mistrender, hier getint in de kleuren van het
 * wordmark (groen → teal → cyaan → blauw), met een stippenmatrix als een
 * telefoonscherm van dichtbij, groene en cyaan lichtpuntjes, en eronder een
 * wand van echte telefooncaptures die fogReveal.js blootlegt.
 *
 * Wat hier getoetst wordt, gaat stil kapot: niets breekt, het ziet er alleen
 * fout uit.
 *
 * 1. De video moet de hele hero bedekken (object-fit: cover) in een eigen,
 *    geïsoleerde laag; anders kleurt de multiply-tint de hele pagina.
 * 2. Onder de mist staan alleen echte captures uit public/launch/app-real/.
 * 3. De muis wordt alleen in fogReveal.js gelezen, nergens anders in de hero.
 * 4. Reduced motion: posterframe, stilstaande puntjes, geen onthulling.
 *
 * Run: node scripts/verify-landing-hero-light.mjs
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const css = readFileSync("src/app/companion-landing.css", "utf8");
const hero = readFileSync("src/components/marketing/landing/LandingHero.tsx", "utf8");
const film = readFileSync("src/components/marketing/landing/LandingFilm.tsx", "utf8");
const header = readFileSync("src/components/marketing/landing/LandingHeader.tsx", "utf8");
const pagina = readFileSync("src/app/page.tsx", "utf8");
const reveal = readFileSync("src/components/marketing/landing/fogReveal.js", "utf8");
const copy = readFileSync("src/lib/marketing/landingCopy.ts", "utf8");

/** De body van één CSS-regel die op een eigen regel begint (geen komma ervoor). */
function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const match of css.matchAll(new RegExp(`^${escaped}\\s*\\{`, "gm"))) {
    if (!css.slice(0, match.index).trimEnd().endsWith(",")) {
      return css.slice(match.index, css.indexOf("}", match.index));
    }
  }
  assert.fail(`${selector} bestaat niet meer als eigen regel in companion-landing.css`);
}

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

console.log("het licht op de hero");

check("de pagina laadt de landing-stylesheet en staat op de donkere basis", () => {
  assert.ok(pagina.includes('import "./companion-landing.css"'), "page.tsx importeert de stylesheet niet");
  assert.match(rule(".cl"), /--bg:\s*#040506/, "de basis is niet meer #040506");
});

check("de pagina groeit mee op grote schermen", () => {
  assert.match(rule(".cl"), /--maxw:\s*clamp\(1320px,\s*80vw,\s*2000px\)/, "op 3000px+ werd alles klein");
});

check("de mock-ups groeien mee op grote schermen, en eronder verandert niets", () => {
  // Luka, december 2026: op zijn scherm van 3000px+ waren de telefoons
  // postzegels naast de layout van 2000px. --mz schaalt de px-maten van de
  // telefoons in stappen; onder 1800px blijft hij 1.
  assert.match(rule(".cl"), /--mz:\s*1;/, "zonder basiswaarde 1 verandert er ook onder 1800px iets");
  const stappen = [...css.matchAll(/@media \(min-width: (\d+)px\) \{\s*\.cl \{\s*--mz:\s*([\d.]+);/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.deepEqual(stappen, [[1800, 1.2], [2200, 1.4], [2700, 1.65], [3200, 1.85]], "de schaaltrappen zijn veranderd");
  const groot = css.slice(css.indexOf("/* ─── big screens"));
  for (const [naam, patroon] of [
    ["hero-telefoon", /--hero-pw:\s*calc\(300px \* var\(--mz\)\)/],
    ["film-telefoon", /--film-pw:\s*min\(calc\(\(100svh - var\(--nav-h\)\) \* 0\.4\),\s*calc\(320px \* var\(--mz\)\)\)/],
    ["features-telefoon", /\.cl-feat-shot \.cl-phone \{\s*--pw:\s*calc\(230px \* var\(--mz\)\)/],
  ]) {
    assert.match(groot, patroon, `de ${naam} schaalt niet mee met --mz`);
  }
  // de film blijft op hoogte begrensd, zodat de gepinde telefoon in het scherm past
  assert.match(groot, /100svh - var\(--nav-h\)/);
});

check("de mist vult de hele hero, in een eigen geïsoleerde laag", () => {
  assert.match(rule(".cl-hero"), /background:\s*var\(--bg\)/);
  const mist = rule(".cl-mist");
  assert.match(mist, /inset:\s*0/);
  assert.match(mist, /isolation:\s*isolate/, "zonder isolatie kleurt de tint de hele pagina");
  const video = rule(".cl-mist video");
  assert.match(video, /object-fit:\s*cover/, "de mist moet de hele hero bedekken");
  assert.match(video, /width:\s*100%/);
  assert.match(video, /height:\s*100%/);
  assert.match(video, /filter:\s*brightness\(1\.7\)\s*contrast\(1\.1\)/);
});

check("de video is de neutrale mist: AV1 eerst, dan H.264, met poster", () => {
  const av1 = hero.indexOf("/landing/mist/mist-av1.mp4");
  const h264 = hero.indexOf("/landing/mist/mist-h264.mp4");
  assert.ok(av1 > 0 && h264 > av1, "AV1 moet vóór H.264 staan");
  for (const attr of ["muted", "playsInline", "loop", "autoPlay", 'poster="/landing/mist/mist-poster.jpg"']) {
    assert.ok(hero.includes(attr), `${attr} ontbreekt op de video`);
  }
  for (const f of ["mist-av1.mp4", "mist-h264.mp4", "mist-poster.jpg"]) {
    assert.ok(existsSync(`public/landing/mist/${f}`), `${f} ontbreekt`);
  }
  for (const oud of ["public/landing/beam", "public/landing/fog"]) {
    assert.ok(!existsSync(oud), `${oud} hoort weg te zijn`);
  }
  assert.ok(!/landing\/(beam|fog)\//.test(hero + css), "de oude bundel- of mistclip is terug");
});

check("de tint is AXE Companion: multiply in de kleuren van het wordmark", () => {
  const tint = rule(".cl-mist-tint");
  assert.match(tint, /mix-blend-mode:\s*multiply/);
  // gemeten uit public/axe-companion-wordmark.png
  for (const kleur of ["#65d96e", "#33cc9a", "#25c1aa", "#26a2bd", "#3870d6"]) {
    assert.ok(tint.includes(kleur), `wordmark-kleur ${kleur} ontbreekt in de tint`);
  }
  assert.ok(hero.includes("cl-mist-tint"));
});

check("een stippenmatrix als een telefoonscherm, geen huly-raster", () => {
  const dots = rule(".cl-mist-dots");
  assert.match(dots, /mix-blend-mode:\s*multiply/);
  assert.match(dots, /radial-gradient/, "stippen, geen lijnen");
  assert.match(dots, /4px 4px/);
  assert.match(dots, /opacity:\s*0?\.45/);
  assert.ok(!css.includes("cl-fog-grid"), "het vierkante raster is terug");
});

check("groene en cyaan lichtpuntjes op een canvas", () => {
  assert.match(hero, /<canvas[^>]*cl-mist-motes/);
  assert.match(hero, /MOTES_DESKTOP = 80/);
  assert.match(hero, /MOTES_PHONE = 30/);
  assert.match(hero, /MOTE_GREEN = "#65d96e"/);
  assert.match(hero, /MOTE_CYAN = "#3fd6e6"/);
  assert.match(hero, /requestAnimationFrame\(tick\)/);
  assert.match(hero, /cancelAnimationFrame/);
});

check("de rook wijkt via fogReveal.js, en wordt netjes opgeruimd", () => {
  assert.match(hero, /import \{ createFogReveal \} from "\.\/fogReveal"/);
  assert.match(hero, /createFogReveal\(canvas, hero, buildScene\)/);
  assert.match(hero, /reveal\?\.destroy\(\)/, "zonder destroy blijft er na StrictMode een tweede onthulling hangen");
  assert.match(hero, /<canvas[^>]*cl-mist-reveal/);
  const laag = rule(".cl-mist-reveal");
  assert.match(laag, /z-index:\s*1/, "de onthulling hoort boven de mist");
  assert.match(laag, /pointer-events:\s*none/);
  assert.match(rule(".cl-hero-grid"), /z-index:\s*2/, "tekst en telefoon horen boven de onthulling");
  assert.match(reveal, /prefers-reduced-motion: reduce/, "reduced motion: geen onthulling");
  assert.match(reveal, /wander/, "telefoons krijgen een dwalend punt");
});

check("onder de rook staan alleen echte captures", () => {
  assert.match(hero, /WALL_SOURCES = Object\.values\(LANDING_APP_CAPTURES\)/);
  const code = hero.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  // de mistposter is de mist zelf, geen scherm; alles daarnaast is verboden
  const paden = [...code.matchAll(/["'`](\/[^"'`]+\.(?:png|jpe?g|webp))["'`]/g)]
    .map((m) => m[1])
    .filter((pad) => pad !== "/landing/mist/mist-poster.jpg");
  assert.deepEqual(paden, [], `de hero typt eigen beeldpaden: ${paden.join(", ")}`);
  for (const m of copy.matchAll(/src: "([^"]+)"/g)) {
    if (!m[1].startsWith("/launch/app-real/")) continue;
    assert.ok(existsSync(`public${m[1]}`), `${m[1]} ontbreekt`);
  }
  assert.match(hero, /CAPTURE_ASPECT = 2622 \/ 1206/);
  assert.match(hero, /TILE_DESKTOP = 0\.13/);
  assert.match(hero, /TILE_PHONE = 0\.42/);
});

check("de muis wordt alleen in fogReveal.js gelezen", () => {
  const code = hero.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(
    !/onPointer|onMouse|pointermove|pointerenter|pointerleave|mousemove|mouseenter|mouseleave|clientX|clientY/i.test(code),
    "de hero leest zelf de muis; dat hoort alleen in fogReveal.js",
  );
  assert.match(reveal, /pointermove/, "fogReveal.js leest de muis niet meer");
});

check("de tekst blijft leesbaar: een donkere put achter kop en copy", () => {
  assert.match(css, /\.cl-hero-title::before,\s*\n\.cl-hero-copy::before\s*\{[^}]*radial-gradient\(/);
});

check("het randlicht op de telefoon in de groen-teal run", () => {
  assert.ok(hero.includes("cl-beam-hit") && hero.includes("cl-phone-edge"));
  assert.match(rule(".cl-beam-hit"), /height:\s*1px/);
  assert.match(rule(".cl-beam-hit"), /rgba\(101, 217, 110/);
  assert.match(rule(".cl-phone-edge"), /rgba\(37, 193, 170/);
  assert.match(rule(".cl-phone-edge"), /mask-composite/);
});

check("video en puntjes pauzeren buiten beeld en in een verborgen tab", () => {
  assert.match(hero, /IntersectionObserver/);
  assert.match(hero, /visibilitychange/);
  assert.match(hero, /document\.hidden/);
});

check("prefers-reduced-motion: alleen de poster, stilstaande puntjes, geen onthulling, en de film pint niet", () => {
  assert.match(hero, /prefers-reduced-motion: reduce/);
  assert.match(hero, /removeAttribute\("autoplay"\)/);
  assert.match(hero, /draw\(0\)/, "bij reduced motion hoort één stilstaand frame");
  assert.match(reveal, /prefers-reduced-motion: reduce\)'\)\.matches\) return null/, "geen onthulling bij reduced motion");
  assert.match(film, /prefers-reduced-motion: reduce/);
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reduced, /\.cl-film-sticky\s*\{[^}]*position:\s*static/, "de film blijft gepind");
  assert.match(reduced, /\.cl-beat-shot\s*\{[^}]*display:\s*block/, "zonder pin moet elke beat zijn eigen scherm tonen");
});

check("de film schrijft alleen transform en opacity", () => {
  const writes = [...film.matchAll(/\.style\.([a-zA-Z]+)\s*=/g)].map((m) => m[1]);
  assert.ok(writes.length > 0, "de film schrijft niets meer?");
  for (const prop of writes) {
    assert.ok(["transform", "opacity", "visibility"].includes(prop), `de film schrijft style.${prop} — layout-thrash`);
  }
  assert.match(film, /requestAnimationFrame/);
});

check("de WebGL-rook is weg", () => {
  assert.ok(!existsSync("src/components/marketing/smoke"), "smoke/ bestaat weer");
  assert.ok(!/HeroSmoke|fluidReveal/.test(hero + pagina), "de rook wordt weer geïmporteerd");
});

console.log("");
console.log("de header");

check("de header draagt de switcher en knipt hem niet af", () => {
  assert.ok(header.includes('<AppSwitcher current="companion" />'));
  assert.ok(!/overflow-hidden/.test(header), "de header klipt, en dan is het switcher-paneel weg");
  assert.doesNotMatch(rule(".cl-nav"), /overflow:\s*hidden/);
});

console.log("");
console.log("geen voorbeelden");

check("geen voorbeeldcijfers meer op de pagina", () => {
  assert.ok(!existsSync("src/components/marketing/landing/LandingBehaviorMap.tsx"), "de voorbeeld-map is terug");
  assert.ok(!pagina.includes("<LandingBehaviorMap"), "de map staat weer op de pagina");
});

check("geen mockup met verzonnen inhoud", () => {
  // Het paar behavior-phone-*-transparent.png toonde verbeteringen die niet
  // bestaan; verify-landing-claims leest alleen tekst, dus deze check kijkt
  // naar de bestandsnamen. Commentaar eerst eruit, anders faalt hij op zijn
  // eigen uitleg.
  const zonderUitleg = (bron) => bron.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  for (const bestand of ["behavior-phone-left-transparent", "behavior-phone-right-transparent"]) {
    assert.ok(!zonderUitleg(pagina + hero + film).includes(bestand), `${bestand} staat weer op de landing`);
  }
});

console.log("");
console.log(`${passed} checks passed`);
