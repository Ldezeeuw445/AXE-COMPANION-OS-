import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { liquiditySweeps, midnightOpen, previousPeriodLevels, swingPoints, type LevelBar } from './levels';

/** Same cases as Trading OS packages/trading-core/src/ta/levels.test.ts (node:test here). */
const H = 3600_000;
const bar = (timestamp: number, o: number, h: number, l: number, c: number): LevelBar => ({ timestamp, open: o, high: h, low: l, close: c });

describe('swingPoints + liquiditySweeps', () => {
  // A swing low at 95 (bar 3); bar 5 wicks to 94 and closes back above 95.
  const bars: LevelBar[] = [
    [100, 101, 99, 100], [100, 100, 98, 98], [98, 99, 96, 97], [97, 98, 95, 97.5], [97.5, 99, 96.5, 98],
    [98, 98.5, 94, 96], [96, 99, 95.5, 98.5], [98.5, 100, 98, 99.5], [99.5, 101, 99, 100],
  ].map(([o, h, l, c], i) => bar(i * H, o, h, l, c));
  it('finds the swing low and the sweep that took it', () => {
    const sw = swingPoints(bars, 1);
    assert.ok(sw.some((s) => s.kind === 'low' && s.index === 3 && s.price === 95));
    const sweeps = liquiditySweeps(bars, swingPoints(bars, 1));
    assert.deepEqual(sweeps[0], { index: 5, price: 94, bullish: true, swingIndex: 3, swingPrice: 95 });
  });
});

describe('previousPeriodLevels', () => {
  it('returns the previous UTC day high/low', () => {
    const d0 = Date.UTC(2026, 11, 1);
    const bars = [bar(d0, 1, 5, 0.5, 2), bar(d0 + 12 * H, 2, 6, 1, 3), bar(d0 + 26 * H, 3, 4, 2.5, 3)];
    assert.deepEqual(previousPeriodLevels(bars, 'day'), { high: 6, low: 0.5, label: 'D' });
  });
});

describe('midnightOpen', () => {
  it('uses the first bar of the New York day', () => {
    // 2026-12-04 03:00Z..10:00Z hourly; New York midnight (UTC-5) = 05:00Z.
    const t0 = Date.UTC(2026, 11, 4, 3);
    const bars = Array.from({ length: 8 }, (_, i) => bar(t0 + i * H, 100 + i, 101 + i, 99 + i, 100.5 + i));
    assert.deepEqual(midnightOpen(bars), { index: 2, price: 102 });
  });
  it('is null when the day starts before the data', () => {
    const t0 = Date.UTC(2026, 11, 4, 6);
    const bars = Array.from({ length: 3 }, (_, i) => bar(t0 + i * H, 1, 2, 0, 1));
    assert.equal(midnightOpen(bars), null);
  });
});
