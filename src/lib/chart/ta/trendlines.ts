/**
 * Auto trendlines with breaks, the LuxAlgo "Trendlines with Breaks" way:
 * every confirmed pivot high starts a descending line and every pivot low an
 * ascending one, sloped by ATR(length) / length × mult. A close through the
 * projected line is a break ("B" tag). Lines are back-painted from the pivot.
 *
 * Shared, dependency-free maths: Trading OS (`packages/trading-core/src/ta`)
 * and AXE Companion (`src/lib/chart/ta`) carry byte-identical copies, pinned
 * by `parity/manifest.json`. O(n): run once per candle set, not on pan.
 */

export type TrendBar = { high: number; low: number; close: number };
export type TrendPoint = { index: number; price: number };

export type Trendline = {
  /** `upper`: from a pivot high, descending (breaks up). `lower`: from a pivot low, ascending (breaks down). */
  kind: 'upper' | 'lower';
  from: TrendPoint;
  /** Bar where the pivot is confirmed (`from.index + length`). */
  confirmedAt: number;
  /** Price change per bar (negative for upper lines). */
  slope: number;
  /** Line end: the break bar, the next pivot's confirmation, or the last bar. */
  to: TrendPoint;
  /** First close through the line, if any. */
  broken: TrendPoint | null;
  /** Still the newest line on its side and not broken. */
  active: boolean;
};

export type TrendBreak = { index: number; price: number; bullish: boolean };

/** Wilder ATR (Pine `ta.atr`), seeded with the SMA of the first `period` true ranges. */
export function wilderAtr(bars: readonly TrendBar[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(bars.length).fill(null);
  let atr = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const tr = i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close));
    if (i < period) {
      atr += tr;
      if (i === period - 1) {
        atr /= period;
        out[i] = atr;
      }
      continue;
    }
    atr = (atr * (period - 1) + tr) / period;
    out[i] = atr;
  }
  return out;
}

/** Pine-style pivot: strictly above the `n` bars on the left, not below the `n` bars on the right. */
function isPivot(bars: readonly TrendBar[], p: number, n: number, high: boolean): boolean {
  const v = high ? bars[p].high : bars[p].low;
  for (let k = p - n; k <= p + n; k++) {
    if (k === p) continue;
    const w = high ? bars[k].high : bars[k].low;
    if (k < p ? (high ? w >= v : w <= v) : high ? w > v : w < v) return false;
  }
  return true;
}

export function trendlinesWithBreaks(
  bars: readonly TrendBar[],
  opts: { length?: number; mult?: number; limit?: number; breakLimit?: number } = {},
): { lines: Trendline[]; breaks: TrendBreak[] } {
  const { length = 14, mult = 1, limit = 3, breakLimit = 12 } = opts;
  const n = bars.length;
  if (n < 2 * length + 2) return { lines: [], breaks: [] };
  const atr = wilderAtr(bars, length);
  const all: Trendline[] = [];
  for (const kind of ['upper', 'lower'] as const) {
    const high = kind === 'upper';
    const pivots: number[] = [];
    for (let p = length; p < n - length; p++) if (isPivot(bars, p, length, high)) pivots.push(p);
    for (let j = 0; j < pivots.length; j++) {
      const p = pivots[j];
      const c = p + length;
      const s = ((atr[c] ?? 0) / length) * mult;
      if (!(s > 0)) continue;
      const slope = high ? -s : s;
      const price = high ? bars[p].high : bars[p].low;
      const at = (i: number) => price + slope * (i - p);
      const stop = j + 1 < pivots.length ? pivots[j + 1] + length - 1 : n - 1;
      let broken: TrendPoint | null = null;
      for (let i = c + 1; i <= stop; i++) {
        const cl = bars[i].close;
        if (high ? cl > at(i) : cl < at(i)) {
          broken = { index: i, price: cl };
          break;
        }
      }
      const end = broken ? broken.index : stop;
      all.push({
        kind,
        from: { index: p, price },
        confirmedAt: c,
        slope,
        to: { index: end, price: at(end) },
        broken,
        active: !broken && j === pivots.length - 1,
      });
    }
  }
  const breaks = all
    .filter((l) => l.broken)
    .map((l) => ({ index: l.broken!.index, price: l.broken!.price, bullish: l.kind === 'upper' }))
    .sort((a, b) => a.index - b.index || Number(a.bullish) - Number(b.bullish))
    .slice(-breakLimit);
  const lines = (['upper', 'lower'] as const)
    .flatMap((k) => all.filter((l) => l.kind === k).slice(-limit))
    .sort((a, b) => a.from.index - b.from.index || a.kind.localeCompare(b.kind));
  return { lines, breaks };
}
