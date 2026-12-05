/**
 * RSI / MACD divergences (regular + hidden) and candlestick patterns.
 *
 * Shared, dependency-free maths: Trading OS (`packages/trading-core/src/ta`)
 * and AXE Companion (`src/lib/chart/ta`) carry byte-identical copies, pinned
 * by `parity/manifest.json`. `rsi` / `ema` / `macd` here are the same
 * algorithms as Companion's `indicatorMath` (Wilder RSI with an SMA seed, EMA
 * seeded with an SMA), so divergence lines land exactly on the RSI / MACD panes.
 */

export type PatternBar = { open: number; high: number; low: number; close: number };

export function ema(values: ReadonlyArray<number | null>, period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null);
  if (period <= 0) return out;
  const k = 2 / (period + 1);
  let e: number | null = null;
  const seed: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (e == null) {
      seed.push(v);
      if (seed.length === period) {
        e = seed.reduce((s, x) => s + x, 0) / period;
        out[i] = e;
      }
      continue;
    }
    e = v * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}

export function rsi(closes: readonly number[], period = 14): Array<number | null> {
  const out: Array<number | null> = Array(closes.length).fill(null);
  if (closes.length <= period || period <= 0) return out;
  const val = (g: number, l: number) => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const ch = closes[i] - closes[i - 1];
    if (ch >= 0) gain += ch;
    else loss -= ch;
  }
  gain /= period;
  loss /= period;
  out[period] = val(gain, loss);
  for (let i = period + 1; i < closes.length; i++) {
    const ch = closes[i] - closes[i - 1];
    gain = (gain * (period - 1) + (ch >= 0 ? ch : 0)) / period;
    loss = (loss * (period - 1) + (ch < 0 ? -ch : 0)) / period;
    out[i] = val(gain, loss);
  }
  return out;
}

/** MACD line (fast EMA − slow EMA), as Companion's MACD pane draws it. */
export function macdLine(closes: readonly number[], fast = 12, slow = 26): Array<number | null> {
  const f = ema(closes, fast);
  const s = ema(closes, slow);
  return closes.map((_, i) => (f[i] == null || s[i] == null ? null : (f[i] as number) - (s[i] as number)));
}

export type DivergencePoint = { index: number; price: number; value: number };
export type Divergence = {
  kind: 'regular' | 'hidden';
  bullish: boolean;
  from: DivergencePoint;
  to: DivergencePoint;
};

/**
 * Divergences between price and an oscillator, TradingView-style: pivots on
 * the oscillator (`left` / `right` bars), consecutive pivots 5–60 bars apart.
 * Regular bullish: price lower low, oscillator higher low. Hidden bullish:
 * price higher low, oscillator lower low (bearish mirrored on highs).
 * Newest `limit` returned, oldest first.
 */
export function divergences(
  bars: readonly PatternBar[],
  osc: ReadonlyArray<number | null>,
  opts: { left?: number; right?: number; minRange?: number; maxRange?: number; limit?: number } = {},
): Divergence[] {
  const { left = 5, right = 5, minRange = 5, maxRange = 60, limit = 8 } = opts;
  const lows: number[] = [];
  const highs: number[] = [];
  for (let i = left; i < osc.length - right; i++) {
    const v = osc[i];
    if (v == null) continue;
    let isLow = true;
    let isHigh = true;
    for (let j = i - left; j <= i + right && (isLow || isHigh); j++) {
      if (j === i) continue;
      const w = osc[j];
      if (w == null) {
        isLow = false;
        isHigh = false;
        break;
      }
      if (j < i ? w < v : w <= v) isLow = false;
      if (j < i ? w > v : w >= v) isHigh = false;
    }
    if (isLow) lows.push(i);
    if (isHigh) highs.push(i);
  }
  const out: Divergence[] = [];
  const pair = (pivots: number[], low: boolean) => {
    for (let k = 1; k < pivots.length; k++) {
      const p = pivots[k - 1];
      const c = pivots[k];
      if (c - p < minRange || c - p > maxRange) continue;
      const op = osc[p] as number;
      const oc = osc[c] as number;
      const pp = low ? bars[p].low : bars[p].high;
      const pc = low ? bars[c].low : bars[c].high;
      let kind: Divergence['kind'] | null = null;
      if (low) {
        if (pc < pp && oc > op) kind = 'regular';
        else if (pc > pp && oc < op) kind = 'hidden';
      } else {
        if (pc > pp && oc < op) kind = 'regular';
        else if (pc < pp && oc > op) kind = 'hidden';
      }
      if (kind) out.push({ kind, bullish: low, from: { index: p, price: pp, value: op }, to: { index: c, price: pc, value: oc } });
    }
  };
  pair(lows, true);
  pair(highs, false);
  out.sort((a, b) => a.to.index - b.to.index || Number(b.bullish) - Number(a.bullish));
  return out.slice(-limit);
}

export const rsiDivergences = (bars: readonly PatternBar[], period = 14) => divergences(bars, rsi(bars.map((b) => b.close), period));
export const macdDivergences = (bars: readonly PatternBar[]) => divergences(bars, macdLine(bars.map((b) => b.close)));

export type CandlePatternName =
  | 'Morning Star'
  | 'Evening Star'
  | 'Bullish Engulfing'
  | 'Bearish Engulfing'
  | 'Hammer'
  | 'Shooting Star'
  | 'Pin Bar'
  | 'Doji'
  | 'Outside Bar'
  | 'Inside Bar';

export type CandlePattern = {
  index: number;
  name: CandlePatternName;
  /** Small tag text. */
  short: string;
  /** true bullish, false bearish, null neutral. */
  bullish: boolean | null;
};

/** Legend for the small tags (both apps show the same text). */
export const PATTERN_SHORT: Record<CandlePatternName, string> = {
  'Morning Star': 'MS',
  'Evening Star': 'ES',
  'Bullish Engulfing': 'E',
  'Bearish Engulfing': 'E',
  Hammer: 'H',
  'Shooting Star': 'SS',
  'Pin Bar': 'PB',
  Doji: 'D',
  'Outside Bar': 'Out',
  'Inside Bar': 'In',
};

/**
 * One pattern per bar, strongest first: star → engulfing → hammer / shooting
 * star / pin bar → doji → outside bar → inside bar. Candles smaller than a
 * quarter ATR(14) are ignored (noise), except inside bars. Hammer / shooting
 * star need the prior 5-bar move (down / up); otherwise a long-wick candle is
 * a pin bar. Newest `limit` returned, oldest first.
 */
export function candlePatterns(bars: readonly PatternBar[], opts: { limit?: number; minAtr?: number } = {}): CandlePattern[] {
  const { limit = 40, minAtr = 0.25 } = opts;
  const out: CandlePattern[] = [];
  let atr = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const tr = i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close));
    atr = i < 14 ? (atr * i + tr) / (i + 1) : (atr * 13 + tr) / 14;
    if (i < 2) continue;
    const p = bars[i - 1];
    const q = bars[i - 2];
    const range = b.high - b.low;
    const body = Math.abs(b.close - b.open);
    const upper = b.high - Math.max(b.open, b.close);
    const lower = Math.min(b.open, b.close) - b.low;
    const bigEnough = range >= atr * minAtr && range > 0;
    const pBody = Math.abs(p.close - p.open);
    const qBody = Math.abs(q.close - q.open);
    const ref = bars[Math.max(0, i - 6)].close;
    const downBefore = p.close < ref;
    const upBefore = p.close > ref;
    const push = (name: CandlePatternName, bullish: boolean | null) => out.push({ index: i, name, short: PATTERN_SHORT[name], bullish });
    const qMid = (q.open + q.close) / 2;
    if (bigEnough && qBody >= atr * 0.5 && pBody <= qBody * 0.3) {
      if (q.close < q.open && b.close > b.open && b.close > qMid) {
        push('Morning Star', true);
        continue;
      }
      if (q.close > q.open && b.close < b.open && b.close < qMid) {
        push('Evening Star', false);
        continue;
      }
    }
    if (bigEnough && body > pBody && pBody > 0) {
      if (p.close < p.open && b.close > b.open && b.open <= p.close && b.close >= p.open) {
        push('Bullish Engulfing', true);
        continue;
      }
      if (p.close > p.open && b.close < b.open && b.open >= p.close && b.close <= p.open) {
        push('Bearish Engulfing', false);
        continue;
      }
    }
    if (bigEnough && body <= range * 0.35) {
      if (lower >= Math.max(body * 2, range * 0.6) && upper <= range * 0.25) {
        push(downBefore ? 'Hammer' : 'Pin Bar', true);
        continue;
      }
      if (upper >= Math.max(body * 2, range * 0.6) && lower <= range * 0.25) {
        push(upBefore ? 'Shooting Star' : 'Pin Bar', false);
        continue;
      }
    }
    if (bigEnough && body <= range * 0.1) {
      push('Doji', null);
      continue;
    }
    if (bigEnough && b.high > p.high && b.low < p.low) {
      push('Outside Bar', b.close > b.open ? true : b.close < b.open ? false : null);
      continue;
    }
    if (b.high < p.high && b.low > p.low) push('Inside Bar', null);
  }
  return out.slice(-limit);
}
