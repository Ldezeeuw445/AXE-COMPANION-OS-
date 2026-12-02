import { test } from "node:test";
import assert from "node:assert/strict";
import { chokepointBox, liveActivityLabel } from "./chokepointActivity";

test("a 60 nm radius is one degree of latitude", () => {
  const box = chokepointBox(0, 10, 60);
  assert.equal(box.minLat, -1);
  assert.equal(box.maxLat, 1);
  assert.ok(Math.abs(box.maxLon - 11) < 1e-9, "at the equator longitude matches latitude");
});

test("longitude widens away from the equator", () => {
  const box = chokepointBox(60, 0, 60);
  assert.ok(box.maxLon > 1.9 && box.maxLon < 2.1, "cos(60°) = 0.5 doubles the span");
});

test("the label states both counts, and says when it has none", () => {
  assert.equal(
    liveActivityLabel({ militaryAircraft24h: 2, naturalEvents7d: 0, checkedAt: "x" }),
    "2 military aircraft (24h) · 0 natural events (7d)",
  );
  assert.equal(liveActivityLabel(null), "Live activity unavailable");
});
