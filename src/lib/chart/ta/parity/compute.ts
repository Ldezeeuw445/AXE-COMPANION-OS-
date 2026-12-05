/**
 * Batch-1 outputs on the shared parity candles. The same file lives in AXE
 * Companion (`src/lib/chart/ta/parity/compute.ts`); both apps compare it with
 * `golden.json`, so the two interfaces provably show the same levels.
 */
import { equalHighsLows, premiumDiscount } from '../liquidity';
import { chartPatterns, zigzagPivots } from '../chartPatterns';
import { layoutLabels } from '../labelLayout';
import { candlePatterns, macdDivergences, macdLine, rsi, rsiDivergences } from '../patterns';
import { ICT_MACROS, KILLZONES, SESSIONS, ictMacros, openingGaps, sessionBoxes, vwapBands } from '../sessions';
import { trendlinesWithBreaks, wilderAtr } from '../trendlines';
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

/** Batch 3: divergences, candle patterns, RSI / MACD samples, plus a label-layout case. */
export function computeBatch3(candles: readonly ParityCandle[]) {
  const bars = candles.map((c) => ({ open: c.open, high: c.high, low: c.low, close: c.close }));
  const closes = bars.map((b) => b.close);
  return {
    rsiDivergences: rsiDivergences(bars),
    macdDivergences: macdDivergences(bars),
    patterns: candlePatterns(bars),
    rsi: rsi(closes).filter((_, i) => i % 10 === 0),
    macd: macdLine(closes).filter((_, i) => i % 10 === 0),
    labels: layoutLabels(
      Array.from({ length: 12 }, (_, i) => ({ x: (i % 3) * 30, y: 100 + (i % 5) * 6, w: 48, h: 13, priority: i % 2, fixed: i === 7 })),
      { top: 0, bottom: 200 },
    ),
  };
}

/** Batch 4: chart patterns (outlines, necklines, breakouts, targets) plus the zigzag pivots they are built on. */
export function computeBatch4(candles: readonly ParityCandle[]) {
  const bars = candles.map((c) => ({ high: c.high, low: c.low, close: c.close }));
  return { pivots: zigzagPivots(bars), patterns: chartPatterns(bars) };
}

/** Batch 5: auto trendlines with breaks (B tags), Wilder ATR samples, ICT macros. */
export function computeBatch5(candles: readonly ParityCandle[]) {
  const bars = candles.map((c) => ({ timestamp: Date.parse(c.time), open: c.open, high: c.high, low: c.low, close: c.close }));
  return {
    trendlines: trendlinesWithBreaks(bars),
    trendlines7: trendlinesWithBreaks(bars, { length: 7, mult: 1.5, limit: 6 }),
    atr: wilderAtr(bars).filter((_, i) => i % 10 === 0),
    macros: ictMacros(bars, ICT_MACROS, { limit: 10 }),
  };
}
