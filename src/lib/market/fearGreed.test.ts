import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeFearGreed } from "./fearGreed.ts";

describe("sanitizeFearGreed", () => {
  it("keeps a whole reading", () => {
    const r = sanitizeFearGreed({
      value: 12,
      band: "Extreme Fear",
      asOf: "2026-12-02",
      attribution: "Source: Alternative.me",
    });
    assert.deepEqual(r, {
      value: 12,
      band: "Extreme Fear",
      asOf: "2026-12-02",
      attribution: "Source: Alternative.me",
    });
  });

  it("rounds a fractional value", () => {
    const r = sanitizeFearGreed({ value: 54.6, band: "Neutral", asOf: "2026-12-02" });
    assert.equal(r?.value, 55);
    // Missing attribution falls back to the source line, never blank.
    assert.equal(r?.attribution, "Source: Alternative.me");
  });

  it("rejects out-of-range and non-finite values", () => {
    assert.equal(sanitizeFearGreed({ value: -1, band: "Fear", asOf: "x" }), null);
    assert.equal(sanitizeFearGreed({ value: 101, band: "Greed", asOf: "x" }), null);
    assert.equal(sanitizeFearGreed({ value: Number.NaN, band: "Neutral", asOf: "x" }), null);
    assert.equal(sanitizeFearGreed({ value: "12", band: "Fear", asOf: "x" })?.value, 12);
  });

  it("rejects unknown bands — a silent relabel would be a lie", () => {
    assert.equal(sanitizeFearGreed({ value: 50, band: "Kinda Greedy", asOf: "x" }), null);
    assert.equal(sanitizeFearGreed({ value: 50, band: "", asOf: "x" }), null);
  });

  it("rejects non-objects and null", () => {
    assert.equal(sanitizeFearGreed(null), null);
    assert.equal(sanitizeFearGreed(undefined), null);
    assert.equal(sanitizeFearGreed("Extreme Fear"), null);
    assert.equal(sanitizeFearGreed(12), null);
  });
});
