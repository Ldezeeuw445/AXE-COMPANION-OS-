import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/** Same cases as Trading OS packages/trading-core/src/ta/chartPatterns.test.ts (node:test here). */
import { chartPatterns, zigzagPivots, type ChartPatternKind } from './chartPatterns';

/** Bars along a piecewise-linear path: [bars in leg, price at leg end]. */
function path(pts: Array<[number, number]>) {
  const bars: { open: number; high: number; low: number; close: number }[] = [];
  let prev = pts[0][1];
  for (let s = 1; s < pts.length; s++) {
    const [n, to] = pts[s];
    const from = pts[s - 1][1];
    for (let k = 1; k <= n; k++) {
      const c = from + ((to - from) * k) / n;
      bars.push({ open: prev, close: c, high: Math.max(prev, c) + 0.2, low: Math.min(prev, c) - 0.2 });
      prev = c;
    }
  }
  return bars;
}

const cases: Record<ChartPatternKind, Array<[number, number]>> = {
  double_top: [[0, 100], [12, 120], [8, 110], [8, 120.2], [12, 100]],
  double_bottom: [[0, 120], [12, 100], [8, 110], [8, 99.8], [12, 120]],
  head_shoulders: [[0, 100], [10, 115], [7, 108], [8, 123], [8, 108.5], [7, 115], [12, 96]],
  inverse_head_shoulders: [[0, 123], [10, 108], [7, 115], [8, 100], [8, 114.5], [7, 108], [12, 127]],
  ascending_triangle: [[0, 100], [10, 120], [8, 106], [8, 120], [7, 111], [6, 120], [5, 115], [8, 132]],
  descending_triangle: [[0, 120], [10, 100], [8, 114], [8, 100], [7, 109], [6, 100], [5, 105], [8, 88]],
  symmetrical_triangle: [[0, 95], [10, 130], [9, 102], [8, 125], [7, 108], [6, 120], [5, 113], [8, 132]],
  rising_wedge: [[0, 95], [8, 115], [7, 106], [7, 121], [6, 115], [6, 125], [5, 121.5], [10, 104]],
  falling_wedge: [[0, 125], [8, 105], [7, 114], [7, 99], [6, 105], [6, 95], [5, 98.5], [10, 116]],
  channel_up: [[0, 100], [8, 112], [6, 106], [8, 118], [6, 112], [8, 124], [6, 118], [8, 130], [10, 112]],
  channel_down: [[0, 130], [8, 118], [6, 124], [8, 112], [6, 118], [8, 106], [6, 112], [8, 100], [10, 118]],
  bull_flag: [[0, 100], [6, 99], [8, 130], [5, 125], [5, 128], [5, 122.5], [5, 125.5], [8, 140]],
  bear_flag: [[0, 130], [6, 131], [8, 100], [5, 105], [5, 102], [5, 107.5], [5, 104.5], [8, 90]],
  bull_pennant: [[0, 100], [6, 99], [8, 130], [5, 122], [5, 128.5], [5, 124], [5, 126.8], [8, 140]],
  bear_pennant: [[0, 130], [6, 131], [8, 100], [5, 108], [5, 101.5], [5, 106], [5, 103.2], [8, 90]],
};

const BULLISH = new Set(['double_bottom', 'inverse_head_shoulders', 'ascending_triangle', 'symmetrical_triangle', 'falling_wedge', 'channel_down', 'bull_flag', 'bull_pennant']);

describe('chartPatterns', () => {
  for (const [kind, pts] of Object.entries(cases) as Array<[ChartPatternKind, Array<[number, number]>]>) {
    it(`detects ${kind} with its breakout and measured-move target`, () => {
      const bars = path(pts);
      const found = chartPatterns(bars).filter((p) => p.kind === kind);
      assert.equal(found.length, 1);
      const p = found[0];
      assert.notEqual(p.breakout, null);
      // Each test path breaks out in the direction its last leg moves.
      assert.equal(p.bullish, BULLISH.has(kind));
      assert.ok(Math.abs(p.target.price - (p.target.from.price + (p.bullish ? 1 : -1) * p.target.height)) < 1e-9);
      assert.ok(p.target.height > 0);
      assert.ok(p.start < p.end);
      if (kind.includes('double') || kind.includes('head')) {
        assert.equal(p.points.length, kind.includes('double') ? 3 : 5);
        assert.notEqual(p.neckline, null);
      } else {
        assert.ok(p.upper && p.lower);
      }
      if (kind.includes('flag') || kind.includes('pennant')) assert.notEqual(p.pole, null);
    });
  }

  it('zigzag pivots alternate high / low', () => {
    const pv = zigzagPivots(path(cases.head_shoulders));
    for (let i = 1; i < pv.length; i++) assert.notEqual(pv[i].high, pv[i - 1].high);
  });

  it('a flat range (three equal tops) is not a double top', () => {
    const bars = path([[0, 100], [8, 120], [8, 108], [8, 120], [8, 108], [8, 120], [8, 108]]);
    assert.equal(chartPatterns(bars).some((p) => p.kind === 'double_top'), false);
  });

  it('returns nothing on short input and stays fast on 5k bars (computed once per candle set)', () => {
    assert.deepEqual(chartPatterns(path([[0, 100], [10, 110]])), []);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
    const bars: { high: number; low: number; close: number }[] = [];
    let c = 100;
    for (let i = 0; i < 5000; i++) {
      const o = c;
      c += rnd() * 2 + Math.sin(i / 40);
      bars.push({ close: c, high: Math.max(o, c) + Math.abs(rnd()), low: Math.min(o, c) - Math.abs(rnd()) });
    }
    const t = performance.now();
    const out = chartPatterns(bars);
    assert.ok(performance.now() - t < 250);
    assert.ok(out.length <= 8);
  });
});
