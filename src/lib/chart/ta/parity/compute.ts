/**
 * Batch-1 outputs on the shared parity candles. The same file lives in AXE
 * Companion (`src/lib/chart/ta/parity/compute.ts`); both apps compare it with
 * `golden.json`, so the two interfaces provably show the same levels.
 */
import { equalHighsLows, premiumDiscount } from '../liquidity';
import { KILLZONES, SESSIONS, openingGaps, sessionBoxes, vwapBands } from '../sessions';
import { liquiditySweeps, midnightOpen, previousPeriodLevels, swingPoints, type LevelBar } from '../levels';

export type ParityCandle = { time: string; open: number; high: number; low: number; close: number; volume?: number };

export function computeBatch1(candles: readonly ParityCandle[]) {
  const bars: LevelBar[] = candles.map((c) => ({ timestamp: Date.parse(c.time), open: c.open, high: c.high, low: c.low, close: c.close }));
  return {
    equalHighsLows: equalHighsLows(bars),
    premiumDiscount: premiumDiscount(bars),
    sweeps: liquiditySweeps(bars, swingPoints(bars, 3)),
    previousWeek: previousPeriodLevels(bars, 'week'),
    previousMonth: previousPeriodLevels(bars, 'month'),
    previousDay: previousPeriodLevels(bars, 'day'),
    midnightOpen: midnightOpen(bars),
  };
}

/** Batch 2: sessions, killzones, opening gaps, VWAP σ bands (VWAP / σ sampled every 10th bar). */
export function computeBatch2(candles: readonly ParityCandle[]) {
  const bars = candles.map((c) => ({ timestamp: Date.parse(c.time), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume }));
  const vb = vwapBands(bars);
  return {
    sessions: sessionBoxes(bars, SESSIONS),
    killzones: sessionBoxes(bars, KILLZONES),
    openingGaps: openingGaps(bars),
    vwap: vb.vwap.filter((_, i) => i % 10 === 0),
    sd: vb.sd.filter((_, i) => i % 10 === 0),
  };
}
