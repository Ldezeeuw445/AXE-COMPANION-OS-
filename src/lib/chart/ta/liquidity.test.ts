import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { equalHighsLows, premiumDiscount, swings, type TaCandle } from './liquidity';

/** Same cases as Trading OS packages/trading-core/src/ta/liquidity.test.ts (node:test here). */

/** Candles from a list of (high, low); close = mid. */
const bars = (hl: Array<[number, number]>): TaCandle[] => hl.map(([high, low]) => ({ high, low, close: (high + low) / 2 }));

/** Zigzag with two equal highs at 110 (bars 10 and 30) and a low at 90 (bar 20). */
function eqhSeries(): TaCandle[] {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= 40; i++) {
    const d10 = Math.abs(i - 10);
    const d30 = Math.abs(i - 30);
    const d20 = Math.abs(i - 20);
    let mid = 100;
    if (d10 <= 6) mid = 109 - d10 * 1.2;
    else if (d30 <= 6) mid = 109 - d30 * 1.2;
    else if (d20 <= 4) mid = 92 + d20 * 1.2;
    out.push([mid + 1, mid - 1]);
  }
  return bars(out);
}

describe('swings', () => {
  it('finds confirmed pivots only', () => {
    const s = swings(eqhSeries(), 3, 3);
    assert.deepEqual(s.filter((x) => x.kind === 'high').map((x) => x.index), [10, 30]);
    assert.ok(s.filter((x) => x.kind === 'low').map((x) => x.index).includes(20));
  });
});

describe('equalHighsLows', () => {
  it('pairs two highs within tolerance into one open EQH', () => {
    const lv = equalHighsLows(eqhSeries(), { left: 3, right: 3, tolAtr: 0.2 });
    const eqh = lv.find((l) => l.kind === 'EQH');
    assert.ok(eqh);
    assert.deepEqual(eqh!.touches, [10, 30]);
    assert.ok(Math.abs(eqh!.price - (110)) < 1e-6);
    assert.equal(eqh!.sweptAt, null);
  });
  it('marks the bar that trades through as the sweep', () => {
    const c = eqhSeries();
    c.push({ high: 111, low: 104, close: 105 });
    const eqh = equalHighsLows(c, { left: 3, right: 3, tolAtr: 0.2 }).find((l) => l.kind === 'EQH');
    assert.equal(eqh!.sweptAt, c.length - 1);
  });
  it('ignores highs that are too far apart', () => {
    const c = eqhSeries();
    c[30] = { high: 118, low: 116, close: 117 };
    assert.equal(equalHighsLows(c, { left: 3, right: 3, tolAtr: 0.2 }).some((l) => l.kind === 'EQH'), false);
  });
});

describe('premiumDiscount', () => {
  it('splits the last range at equilibrium with an OTE band', () => {
    const r = premiumDiscount(eqhSeries(), { left: 3, right: 3 })!;
    assert.equal(r.high, 110);
    assert.ok(Math.abs(r.low - (91)) < 1e-6);
    assert.ok(Math.abs(r.equilibrium - ((110 + 91) / 2)) < 1e-6);
    assert.equal(r.leg, 'up');
    assert.ok(Math.abs(r.ote.from - (110 - 19 * 0.786)) < 1e-6);
    assert.ok(Math.abs(r.ote.to - (110 - 19 * 0.618)) < 1e-6);
    assert.equal(r.zone, 'discount');
  });
  it('returns null without both swings', () => {
    assert.equal(premiumDiscount(bars([[2, 1], [3, 2]])), null);
  });
});
