import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { macdSeries, rsiSeries } from '@/lib/chart/indicatorMath';

/** Same cases as Trading OS packages/trading-core/src/ta/patterns.test.ts (node:test here). */
import { candlePatterns, divergences, macdLine, rsi, type PatternBar } from './patterns';

const c = (open: number, high: number, low: number, close: number): PatternBar => ({ open, high, low, close });
/** Filler candles drifting `step` per bar so ATR is ~2. */
const drift = (n: number, start: number, step: number) =>
  Array.from({ length: n }, (_, i) => {
    const o = start + i * step;
    return c(o, Math.max(o, o + step) + 0.5, Math.min(o, o + step) - 0.5, o + step);
  });
const last = (bars: PatternBar[]) => candlePatterns(bars).at(-1);

describe('candlePatterns', () => {
  it('bullish / bearish engulfing', () => {
    const down = drift(10, 120, -1);
    assert.equal(last([...down, c(110, 110.5, 108.5, 109), c(108.8, 111.5, 108.5, 111.2)])?.name, 'Bullish Engulfing');
    const up = drift(10, 100, 1);
    assert.equal(last([...up, c(110, 111.5, 109.5, 111), c(111.2, 111.5, 108.5, 109.5)])?.name, 'Bearish Engulfing');
  });
  it('hammer after a fall, shooting star after a rise, pin bar otherwise', () => {
    assert.deepEqual((({ name, bullish }) => ({ name, bullish }))(last([...drift(10, 120, -1), c(110, 110.2, 106, 110.1)])!), { name: 'Hammer', bullish: true });
    assert.deepEqual((({ name, bullish }) => ({ name, bullish }))(last([...drift(10, 100, 1), c(110, 114, 109.9, 110.1)])!), { name: 'Shooting Star', bullish: false });
    assert.deepEqual((({ name, bullish }) => ({ name, bullish }))(last([...drift(10, 100, 1), c(110, 110.2, 106, 110.1)])!), { name: 'Pin Bar', bullish: true });
  });
  it('doji, inside and outside bars', () => {
    const base = drift(10, 100, 0.2);
    assert.equal(last([...base, c(102, 104, 100, 102.05)])?.name, 'Doji');
    assert.equal(last([...base, c(102, 104, 100, 103.5), c(103, 103.6, 102.2, 102.4)])?.name, 'Inside Bar');
    assert.equal(last([...base, c(102, 103, 101, 101.2), c(101.5, 104, 100, 103)])?.name, 'Outside Bar');
  });
  it('morning / evening star', () => {
    assert.equal(last([...drift(10, 120, -1), c(110, 110.5, 105.5, 106), c(105.8, 106.3, 105, 105.6), c(105.8, 109.5, 105.5, 109.2)])?.name, 'Morning Star');
    assert.equal(last([...drift(10, 100, 1), c(110, 114.5, 109.5, 114), c(114.2, 115, 113.8, 114.4), c(114.2, 114.4, 110.5, 110.8)])?.name, 'Evening Star');
  });
});

describe('divergences', () => {
  it('regular bullish: price lower low, oscillator higher low; hidden bearish mirrored', () => {
    const n = 40;
    const bars = Array.from({ length: n }, (_, i) => c(100, 101, 99, 100));
    const osc: Array<number | null> = Array(n).fill(50);
    // Pivot lows at 10 and 25: price 95 → 93 (lower), osc 20 → 30 (higher).
    bars[10] = c(97, 98, 95, 96);
    bars[25] = c(95, 96, 93, 94);
    osc[10] = 20;
    osc[25] = 30;
    const d = divergences(bars, osc);
    assert.deepEqual(d, [{ kind: 'regular', bullish: true, from: { index: 10, price: 95, value: 20 }, to: { index: 25, price: 93, value: 30 } }]);
    // Highs at 12 and 28: price 104 → 103 (lower high), osc 70 → 80 (higher high) = hidden bearish.
    bars[12] = c(102, 104, 101, 103);
    bars[28] = c(102, 103, 101, 102);
    osc[12] = 70;
    osc[28] = 80;
    const bear = divergences(bars, osc).find((x) => !x.bullish)!;
    assert.deepEqual([bear.kind, bear.from.index, bear.to.index], ['hidden', 12, 28]);
  });
  it('rsi / macd match the textbook shapes', () => {
    const closes = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 5) * 5);
    const r = rsi(closes, 14);
    assert.equal(r[13], null);
    assert.ok((r[14] as number) > 0);
    assert.equal(macdLine(closes).findIndex((v) => v != null), 25);
    // Same numbers as the RSI / MACD panes (indicatorMath), so divergence lines land on them.
    assert.deepEqual(r, rsiSeries(closes, 14));
    assert.deepEqual(macdLine(closes), macdSeries(closes, 12, 26, 9).map((p) => p.macd));
  });
});
