import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/** Same cases as Trading OS packages/trading-core/src/ta/trendlines.test.ts (node:test here). */
import { trendlinesWithBreaks, wilderAtr, type TrendBar } from './trendlines';
import { ICT_MACROS, ictMacros } from './sessions';

/** Bars along a piecewise-linear path: [bars in leg, price at leg end]. */
function path(pts: Array<[number, number]>): TrendBar[] {
  const bars: TrendBar[] = [];
  let prev = pts[0][1];
  for (let s = 1; s < pts.length; s++) {
    const [n, to] = pts[s];
    const from = pts[s - 1][1];
    for (let k = 1; k <= n; k++) {
      const c = from + ((to - from) * k) / n;
      bars.push({ close: c, high: Math.max(prev, c) + 0.3, low: Math.min(prev, c) - 0.3 });
      prev = c;
    }
  }
  return bars;
}

describe('trendlinesWithBreaks', () => {
  it('a pivot high starts a descending line sloped ATR/length; a rally through it is a bullish B', () => {
    const bars = path([[0, 100], [20, 120], [30, 100], [10, 130]]);
    const { lines, breaks } = trendlinesWithBreaks(bars, { length: 5 });
    const up = lines.find((l) => l.kind === 'upper' && l.from.index === 19)!;
    assert.ok(up);
    assert.equal(up.confirmedAt, 24);
    assert.ok(Math.abs(up.slope - -(wilderAtr(bars, 5)[24]! / 5)) < 1e-12);
    assert.notEqual(up.broken, null);
    const at = (i: number) => up.from.price + up.slope * (i - up.from.index);
    assert.ok(bars[up.broken!.index].close > at(up.broken!.index));
    assert.ok(bars[up.broken!.index - 1].close <= at(up.broken!.index - 1));
    assert.ok(breaks.some((b) => b.index === up.broken!.index && b.price === up.broken!.price && b.bullish));
  });

  it('a pivot low starts an ascending line; a drop through it is a bearish B', () => {
    const bars = path([[0, 130], [20, 110], [30, 130], [10, 100]]);
    const { lines, breaks } = trendlinesWithBreaks(bars, { length: 5 });
    const dn = lines.find((l) => l.kind === 'lower' && l.from.index === 19)!;
    assert.ok(dn.slope > 0);
    assert.notEqual(dn.broken, null);
    assert.equal(breaks.some((b) => b.index === dn.broken!.index && !b.bullish), true);
  });

  it('mult scales the slope; short input gives nothing; 5k bars stay fast', () => {
    const bars = path([[0, 100], [20, 120], [30, 100], [10, 130]]);
    const a = trendlinesWithBreaks(bars, { length: 5 }).lines[0];
    const b = trendlinesWithBreaks(bars, { length: 5, mult: 2 }).lines[0];
    assert.ok(Math.abs(b.slope - a.slope * 2) < 1e-12);
    assert.deepEqual(trendlinesWithBreaks(bars.slice(0, 20)), { lines: [], breaks: [] });
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
    const big: TrendBar[] = [];
    let c = 100;
    for (let i = 0; i < 5000; i++) {
      const o = c;
      c += rnd() * 2 + Math.sin(i / 30);
      big.push({ close: c, high: Math.max(o, c) + Math.abs(rnd()), low: Math.min(o, c) - Math.abs(rnd()) });
    }
    const t = performance.now();
    const r = trendlinesWithBreaks(big);
    assert.ok(performance.now() - t < 100);
    assert.ok(r.lines.length <= 6);
    assert.ok(r.breaks.length <= 12);
  });
});

describe('ictMacros', () => {
  // 2026-01-14 is EST (UTC−5): 09:50 New York = 14:50 UTC.
  const day = (stepMin: number, hours = 24) =>
    Array.from({ length: (hours * 60) / stepMin }, (_, i) => {
      const t = Date.UTC(2026, 0, 14, 5, 0) + i * stepMin * 60_000;
      return { timestamp: t, open: 100 + i * 0.01, high: 101 + i * 0.01, low: 99 + i * 0.01, close: 100 + i * 0.01 };
    });

  it('5 m bars: every bar inside 09:50–10:10 New York', () => {
    const bars = day(5);
    const box = ictMacros(bars).find((b) => b.name === 'NY AM Macro 2')!;
    assert.equal(new Date(bars[box.startIndex].timestamp).toISOString(), '2026-01-14T14:50:00.000Z');
    assert.equal(new Date(bars[box.endIndex].timestamp).toISOString(), '2026-01-14T15:05:00.000Z');
    assert.equal(ictMacros(bars).length, ICT_MACROS.length);
  });

  it('1 h bars: the one bar holding each macro midpoint; nothing above 1 h', () => {
    const bars = day(60);
    const box = ictMacros(bars).find((b) => b.name === 'NY AM Macro 2')!;
    assert.equal(box.startIndex, box.endIndex);
    assert.equal(new Date(bars[box.startIndex].timestamp).toISOString(), '2026-01-14T15:00:00.000Z');
    const london = ictMacros(bars).find((b) => b.name === 'London Macro 1')!;
    assert.equal(new Date(bars[london.startIndex].timestamp).toISOString(), '2026-01-14T07:00:00.000Z');
    assert.deepEqual(ictMacros(day(240)), []);
  });
});
