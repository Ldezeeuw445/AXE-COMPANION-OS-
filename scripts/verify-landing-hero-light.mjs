/**
 * Het licht op de hero: huly.io's achtergrond, eigen render. Blauw-violette
 * mist boven de telefoon, een fijn raster erdoorheen en zwevende lichtpuntjes.
 * Niets reageert op de muis (Luka, 1 december 2026: geen lichtbundel, geen
 * muis-effect).
 *
 * De landing is donker (#040506, net als Trading OS). Wat hier getoetst wordt,
 * zijn de dingen die stil kapotgaan: niets breekt, het ziet er alleen fout uit.
 *
 * 1. De clip is zwart buiten de mist. Zonder `mix-blend-mode: lighten` op de
 *    wrapper zie je een zwart vlak; zonder eigen achtergrond op de hero heeft
 *    de blend niets om het zwart in weg te laten vallen. Zonder `isolation`
 *    multipliceert het raster de hele pagina in plaats van alleen de mist.
 * 2. De heldere lijn van de mist ligt op 88% van de cliphoogte. Wie dat getal
 *    kwijtraakt, laat de mist naast of boven de telefoon landen.
 * 3. Video en lichtpuntjes pauzeren buiten beeld en in een verborgen tab, en
 *    bewegen nooit bij prefers-reduced-motion. Ook de film pint dan niet.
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

check("de clip blendt met lighten over een hero die zijn eigen donker schildert", () => {
  assert.match(rule(".cl-beam"), /mix-blend-mode:\s*lighten/);
  assert.match(rule(".cl-beam"), /isolation:\s*isolate/, "zonder isolatie multipliceert het raster de hele pagina");
  assert.match(rule(".cl-hero"), /background:\s*var\(--bg\)/, "zonder eigen achtergrond valt het zwart niet weg");
});

check("de video is de mist: AV1 eerst, dan H.264, met poster, stil en lussend", () => {
  const av1 = hero.indexOf("/landing/fog/fog-av1.mp4");
  const h264 = hero.indexOf("/landing/fog/fog-h264.mp4");
  assert.ok(av1 > 0 && h264 > av1, "AV1 moet vóór H.264 staan");
  for (const attr of ["muted", "playsInline", "loop", "autoPlay", 'poster="/landing/fog/fog-poster.jpg"']) {
    assert.ok(hero.includes(attr), `${attr} ontbreekt op de video`);
  }
  assert.ok(!/landing\/beam\//.test(hero + css), "de lichtbundel is terug");
  assert.ok(!existsSync("public/landing/beam"), "public/landing/beam hoort weg te zijn");
  for (const f of ["fog-av1.mp4", "fog-h264.mp4", "fog-poster.jpg"]) {
    assert.ok(existsSync(`public/landing/fog/${f}`), `${f} ontbreekt`);
  }
  assert.match(rule(".cl-beam video"), /aspect-ratio:\s*16\s*\/\s*9/, "de mistclip is 16:9");
});

check("de heldere lijn van de mist ligt op de bovenrand van de telefoon", () => {
  assert.match(hero, /FOG_LINE_Y = 0\.88/);
  assert.match(hero, /FOG_MIN_BOX = 1\.08/);
  assert.match(hero, /FOG_MIN_STAGE = 1\.3/);
  assert.match(hero, /FOG_TUCK_PX = 3/);
  assert.match(hero, /ResizeObserver/, "de plek moet meebewegen met de lay-out");
  // film en slot-CTA gebruiken het posterframe met dezelfde 88%-lijn
  assert.match(rule(".cl-film-beam"), /fog-poster\.jpg/);
  assert.match(rule(".cl-film-beam"), /0\.88/);
  assert.match(rule(".cl-final-light"), /fog-poster\.jpg/);
});

check("geen harde lijn over de hele breedte: de mist eindigt alleen scherp boven de telefoon", () => {
  // 1 december: de mist eindigde in een felle horizontale lijn over de hele
  // hero, ook achter de tekstkolom. Op Trading OS verdwijnt die achter het
  // brede frame; een telefoon is te smal. Nu: de onderkant van de clip is de
  // vereniging van een verticale fade die vóór 88% op nul staat, en een
  // ellips op de bovenrand van de telefoon.
  for (const selector of [".cl-beam video", ".cl-film-beam"]) {
    const body = rule(selector);
    const mask = body.match(/(?:^|\s)mask:([\s\S]*?);/);
    assert.ok(mask, `${selector} heeft geen mask`);
    const fades = [...mask[1].matchAll(/linear-gradient\(to bottom,\s*#000 0%,[^)]*transparent (\d+)%\)/g)];
    assert.equal(fades.length, 1, `${selector}: de verticale onder-fade ontbreekt`);
    assert.ok(Number(fades[0][1]) < 88, `${selector}: de onder-fade is pas op ${fades[0][1]}% weg — dan staat de lijn op 88% er weer`);
    assert.match(mask[1], /radial-gradient\([^,]*at 50% 88%/, `${selector}: geen ellips op de bovenrand van de telefoon`);
    assert.match(body, /(?:^|\s)mask-composite:\s*intersect,\s*intersect,\s*add/, `${selector}: ellips en fade moeten verenigd worden`);
    assert.match(body, /-webkit-mask-composite:\s*source-in,\s*source-in,\s*source-over/, `${selector}: ook in WebKit`);
  }
  assert.match(hero, /FOG_POOL_WIDTH = 1\.6/);
  assert.match(hero, /--fog-rx/, "de ellips moet de telefoon volgen");
});

check("een fijn raster, alleen in de mist gemultipliceerd", () => {
  assert.ok(hero.includes("cl-fog-grid"), "de hero tekent geen raster");
  const grid = rule(".cl-fog-grid");
  assert.match(grid, /mix-blend-mode:\s*multiply/);
  assert.match(grid, /opacity:\s*0?\.36/);
  assert.match(grid, /4px 4px/);
});

check("zwevende lichtpuntjes op een canvas", () => {
  assert.match(hero, /<canvas[^>]*cl-fog-motes/, "geen canvas voor de lichtpuntjes");
  assert.match(hero, /MOTES_DESKTOP = 70/);
  assert.match(hero, /MOTES_PHONE = 28/);
  assert.match(hero, /requestAnimationFrame\(tick\)/);
  assert.match(hero, /cancelAnimationFrame/, "de puntjes moeten kunnen pauzeren");
});

check("niets in de hero reageert op de muis", () => {
  const code = hero.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(
    !/onPointer|onMouse|pointermove|pointerenter|pointerleave|pointerover|mousemove|mouseenter|mouseleave|mouseover|clientX|clientY/i.test(code),
    "de hero luistert naar de muis",
  );
});

check("waar de mist landt: een naad, een gloed en een randlicht", () => {
  assert.ok(hero.includes("cl-beam-hit") && hero.includes("cl-phone-edge"));
  assert.match(rule(".cl-beam-hit"), /height:\s*1px/);
  assert.match(rule(".cl-beam-hit"), /rgba\(150, 175, 255/, "de naad hoort koel blauw te zijn");
  assert.match(rule(".cl-phone-edge"), /mask-composite/);
});

check("het licht wast niet over de tekst als de telefoon onder de kop staat", () => {
  assert.match(hero, /--beam-from/);
  assert.match(rule(".cl-beam"), /var\(--beam-from/);
});

check("video en puntjes pauzeren buiten beeld en in een verborgen tab", () => {
  assert.match(hero, /IntersectionObserver/);
  assert.match(hero, /visibilitychange/);
  assert.match(hero, /document\.hidden/);
});

check("prefers-reduced-motion: alleen de poster, stilstaande puntjes, en de film pint niet", () => {
  assert.match(hero, /prefers-reduced-motion: reduce/);
  assert.match(hero, /removeAttribute\("autoplay"\)/);
  assert.match(hero, /draw\(0\)/, "bij reduced motion hoort één stilstaand frame");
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
