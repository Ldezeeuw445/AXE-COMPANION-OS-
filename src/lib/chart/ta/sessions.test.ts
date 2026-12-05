import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/** Same cases as Trading OS packages/trading-core/src/ta/sessions.test.ts (node:test here). */
import { KILLZONES, SESSIONS, openingGaps, sessionBoxes, vwapBands, type SessionBar } from './sessions';

const H = 3600_000;
const bar = (timestamp: number, o: number, h: number, l: number, c: number, volume?: number): SessionBar => ({ timestamp, open: o, high: h, low: l, close: c, volume });

describe('sessionBoxes', () => {
  // 2026-12-02 (EST, UTC-5) hourly from 00:00Z for 24 h; price = hour index.
  const t0 = Date.UTC(2026, 11, 2, 0);
  const bars = Array.from({ length: 24 }, (_, i) => bar(t0 + i * H, i, i + 0.5, i - 0.5, i));
  it('London killzone = 02:00–05:00 New York = 07:00–10:00Z', () => {
    const london = sessionBoxes(bars, KILLZONES).find((b) => b.name === 'London')!;
    assert.deepEqual([london.startIndex, london.endIndex, london.high, london.low], [7, 9, 9.5, 6.5]);
  });
  it('New York session 08:00–17:00 New York runs to the last bar and is active', () => {
    const ny = sessionBoxes(bars, SESSIONS).find((b) => b.name === 'New York')!;
    assert.deepEqual([ny.startIndex, ny.endIndex, ny.active], [13, 21, false]);
  });
  it('is empty on 4H bars', () => {
    const b4 = Array.from({ length: 20 }, (_, i) => bar(t0 + i * 4 * H, 1, 2, 0, 1));
    assert.deepEqual(sessionBoxes(b4), []);
  });
});

describe('openingGaps', () => {
  it('finds a daily gap and a weekend gap, none without halts', () => {
    const t0 = Date.UTC(2026, 11, 3, 12);
    const bars = [
      bar(t0, 10, 11, 9, 10), bar(t0 + H, 10, 11, 9, 10.5), bar(t0 + 2 * H, 10.5, 11, 10, 10.8),
      // daily halt: 2 h
      bar(t0 + 4 * H, 11.2, 12, 11, 11.5), bar(t0 + 5 * H, 11.5, 12, 11, 11.6), bar(t0 + 6 * H, 11.6, 12, 11, 11.7),
      // weekend: 49 h
      bar(t0 + 55 * H, 11.0, 11.5, 10.5, 11.1), bar(t0 + 56 * H, 11.1, 11.5, 10.5, 11.2),
    ];
    assert.deepEqual(openingGaps(bars), [
      { kind: 'NDOG', index: 3, top: 11.2, bottom: 10.8, ce: 11 },
      { kind: 'NWOG', index: 6, top: 11.7, bottom: 11, ce: 11.35 },
    ]);
    const flat = Array.from({ length: 10 }, (_, i) => bar(t0 + i * H, i, i + 1, i - 1, i + 0.5));
    assert.deepEqual(openingGaps(flat), []);
  });
});

describe('vwapBands', () => {
  it('volume-weights the typical price and resets at 17:00 New York', () => {
    // 21:00Z = 16:00 NY, 22:00Z = 17:00 NY (new session).
    const t0 = Date.UTC(2026, 11, 2, 20);
    const bars = [bar(t0, 1, 3, 0, 3, 1), bar(t0 + H, 2, 6, 0, 3, 3), bar(t0 + 2 * H, 5, 5, 5, 5, 2)];
    const { vwap, sd } = vwapBands(bars);
    assert.ok(Math.abs((vwap[0] as number) - (2)) < 1e-9);
    assert.ok(Math.abs((vwap[1] as number) - ((2 * 1 + 3 * 3) / 4)) < 1e-9);
    assert.ok(Math.abs((sd[1] as number) - (Math.sqrt((4 * 1 + 9 * 3) / 4 - (11 / 4) ** 2))) < 1e-9);
    assert.deepEqual([vwap[2], sd[2]], [5, 0]);
  });
});
