/**
 * Swings, liquidity sweeps, previous-period highs/lows and the New York
 * midnight open, shared by Trading OS and AXE Companion (pure, self-contained,
 * no imports so Companion can carry a byte-identical copy).
 * INDICATOR-PLAN.md batch 1. Public, widely published definitions only.
 */
export interface LevelBar {
  /** Epoch milliseconds. */
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface LevelSwing {
  index: number;
  price: number;
  kind: 'high' | 'low';
}

export interface Sweep {
  /** Bar that took the liquidity. */
  index: number;
  /** Its wick extreme. */
  price: number;
  /** True for a sell-side sweep (low taken, closed back above). */
  bullish: boolean;
  swingIndex: number;
  swingPrice: number;
}

/** Bars whose high (low) is the extreme of `lookback` bars on both sides (ties count). */
export function swingPoints(bars: readonly LevelBar[], lookback = 3): LevelSwing[] {
  const out: LevelSwing[] = [];
  for (let i = lookback; i < bars.length - lookback; i++) {
    const high = bars[i].high;
    const low = bars[i].low;
    let isHigh = true;
    let isLow = true;
    for (let k = i - lookback; k <= i + lookback; k++) {
      if (bars[k].high > high) isHigh = false;
      if (bars[k].low < low) isLow = false;
    }
    if (isHigh) out.push({ index: i, price: high, kind: 'high' });
    if (isLow) out.push({ index: i, price: low, kind: 'low' });
  }
  return out.sort((a, b) => a.index - b.index);
}

/**
 * Liquidity sweeps: within 9 bars after a swing, a wick beyond it that closes
 * back inside (a swing-failure). Newest first, at most `maxCount`.
 */
export function liquiditySweeps(bars: readonly LevelBar[], swings: readonly LevelSwing[], maxCount = 6): Sweep[] {
  const sweeps: Sweep[] = [];
  for (const s of swings) {
    for (let j = s.index + 1; j < Math.min(bars.length, s.index + 10); j++) {
      const b = bars[j];
      if (s.kind === 'low' && b.low < s.price && b.close > s.price) {
        sweeps.push({ index: j, price: b.low, bullish: true, swingIndex: s.index, swingPrice: s.price });
        break;
      }
      if (s.kind === 'high' && b.high > s.price && b.close < s.price) {
        sweeps.push({ index: j, price: b.high, bullish: false, swingIndex: s.index, swingPrice: s.price });
        break;
      }
    }
  }
  return sweeps.sort((a, b) => b.index - a.index).slice(0, maxCount);
}

export type LevelPeriod = 'day' | 'week' | 'month' | 'quarter';
export interface PeriodLevels {
  high: number;
  low: number;
  /** D / W / M / Q. */
  label: string;
}

/** UTC calendar bucket of a timestamp (week = ISO-like week number from 1 January). */
export function periodKey(ts: number, period: LevelPeriod): string {
  const d = new Date(ts);
  if (period === 'day') return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
  if (period === 'week') {
    const onejan = Date.UTC(d.getUTCFullYear(), 0, 1);
    const week = Math.ceil(((d.getTime() - onejan) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${week}`;
  }
  if (period === 'month') return `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3)}`;
}

/** High / low of the previous complete period before the last bar's period. */
export function previousPeriodLevels(bars: readonly LevelBar[], period: LevelPeriod): PeriodLevels | null {
  if (bars.length === 0) return null;
  const lastKey = periodKey(bars[bars.length - 1].timestamp, period);
  let prevKey: string | null = null;
  for (let i = bars.length - 1; i >= 0; i--) {
    const k = periodKey(bars[i].timestamp, period);
    if (k !== lastKey) {
      prevKey = k;
      break;
    }
  }
  if (!prevKey) return null;
  let high = -Infinity;
  let low = Infinity;
  for (const b of bars) {
    if (periodKey(b.timestamp, period) !== prevKey) continue;
    if (b.high > high) high = b.high;
    if (b.low < low) low = b.low;
  }
  if (!Number.isFinite(high) || !Number.isFinite(low)) return null;
  const label = period === 'day' ? 'D' : period === 'week' ? 'W' : period === 'month' ? 'M' : 'Q';
  return { high, low, label };
}

const nyFormat = new Map<string, Intl.DateTimeFormat>();
function dayKeyIn(ts: number, timeZone: string): string {
  let f = nyFormat.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    nyFormat.set(timeZone, f);
  }
  return f.format(new Date(ts));
}

/**
 * Midnight open: the open of the first bar of the latest calendar day in
 * `timeZone` (New York by default, the ICT convention).
 */
export function midnightOpen(bars: readonly LevelBar[], timeZone = 'America/New_York'): { index: number; price: number } | null {
  if (bars.length === 0) return null;
  const last = dayKeyIn(bars[bars.length - 1].timestamp, timeZone);
  let first = -1;
  for (let i = bars.length - 1; i >= 0; i--) {
    if (dayKeyIn(bars[i].timestamp, timeZone) !== last) break;
    first = i;
  }
  // The day must start inside the data (otherwise its first bar is unknown).
  if (first <= 0) return null;
  return { index: first, price: bars[first].open };
}
