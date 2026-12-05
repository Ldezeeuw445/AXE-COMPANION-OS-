import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { probeRoutesEnabled, PROBE_ROUTES_ENV } from "./probeRoutes";

test("probe routes are off when the flag is absent (production default)", () => {
  assert.equal(probeRoutesEnabled({}), false);
  assert.equal(probeRoutesEnabled({ NODE_ENV: "production" }), false);
});

test("NODE_ENV=development alone does not open them", () => {
  assert.equal(probeRoutesEnabled({ NODE_ENV: "development" }), false);
});

test("only an explicit 1/true opens them", () => {
  assert.equal(probeRoutesEnabled({ [PROBE_ROUTES_ENV]: "1" }), true);
  assert.equal(probeRoutesEnabled({ [PROBE_ROUTES_ENV]: " TRUE " }), true);
  assert.equal(probeRoutesEnabled({ [PROBE_ROUTES_ENV]: "0" }), false);
  assert.equal(probeRoutesEnabled({ [PROBE_ROUTES_ENV]: "yes" }), false);
  assert.equal(probeRoutesEnabled({ [PROBE_ROUTES_ENV]: "" }), false);
});

test("the /marketing layout enforces the gate at request time", () => {
  const src = readFileSync("src/app/marketing/layout.tsx", "utf8");
  assert.match(src, /probeRoutesEnabled\(\)/);
  assert.match(src, /notFound\(\)/);
  // Without connection() a statically prerendered probe would bake in the
  // build-time answer, and `next start` with the flag would still 404.
  assert.match(src, /await connection\(\)/);
});

test("the consumers that shoot probes start the server with the flag", () => {
  const pw = readFileSync("playwright.config.ts", "utf8");
  assert.match(pw, new RegExp(`${PROBE_ROUTES_ENV}:\\s*"1"`));
});
