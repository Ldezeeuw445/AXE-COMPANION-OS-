/**
 * Liquidity & range concepts shared by Trading OS and AXE Companion
 * (pure maths, no chart library). Batch 1 of INDICATOR-PLAN.md.
 *
 * - Equal highs / lows: two or more confirmed swing highs (lows) within a
 *   tolerance of `tolAtr × ATR`, open until price trades through them.
 * - Premium / discount: the dealing range between the latest confirmed swing
 *   high and swing low, split at equilibrium (50 %) with the OTE band
 *   (61.8–78.6 % retracement of the last leg).
 *
 * Public, widely published definitions only.
 */
export interface TaCandle {
  high: number;
  low: number;
  close: number;
}

export interface Swing {
  index: number;
  price: number;
  kind: 'high' | 'low';
}

/** Confirmed pivots: a bar whose high (low) is the extreme of `left` bars before and `right` bars after. */
export function swings(candles: readonly TaCandle[], left = 5, right = 5): Swing[] {
  const out: Swing[] = [];
  for (let i = left; i < candles.length - right; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    let isHigh = true;
    let isLow = true;
    for (let k = i - left; k <= i + right && (isHigh || isLow); k++) {
      if (k === i) continue;
      if (candles[k].high >= h && (k > i || candles[k].high > h)) isHigh = false;
      if (candles[k].low <= l && (k > i || candles[k].low < l)) isLow = false;
    }
    if (isHigh) out.push({ index: i, price: h, kind: 'high' });
    if (isLow) out.push({ index: i, price: l, kind: 'low' });
  }
  return out;
}

/** Wilder ATR (same smoothing as Companion's atrSeries). */
export function atr(candles: readonly TaCandle[], period = 14): number[] {
  const out: number[] = new Array(candles.length).fill(NaN);
  let prev = NaN;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const tr = i === 0 ? c.high - c.low : Math.max(c.high - c.low, Math.abs(c.high - candles[i - 1].close), Math.abs(c.low - candles[i - 1].close));
    if (i < period) {
      sum += tr;
      if (i === period - 1) out[i] = prev = sum / period;
    } else {
      prev = (prev * (period - 1) + tr) / period;
      out[i] = prev;
    }
  }
  return out;
}

export interface EqualLevel {
  kind: 'EQH' | 'EQL';
  /** Average price of the touches. */
  price: number;
  /** Bar indexes of the swings that form it (oldest first). */
  touches: number[];
  /** Bar where price first traded through it (swept), or null while open. */
  sweptAt: number | null;
}

/**
 * Equal highs / lows from confirmed swings. Two swings of the same kind form
 * a level when they are within `tolAtr × ATR` (ATR at the later swing) and no
 * bar between them trades through the level.
 */
export function equalHighsLows(
  candles: readonly TaCandle[],
  opts: { left?: number; right?: number; tolAtr?: number; maxGap?: number; limit?: number } = {},
): EqualLevel[] {
  const { left = 5, right = 5, tolAtr = 0.1, maxGap = 150, limit = 6 } = opts;
  const a = atr(candles, 14);
  const sw = swings(candles, left, right);
  const out: EqualLevel[] = [];
  for (const kind of ['high', 'low'] as const) {
    const list = sw.filter((s) => s.kind === kind);
    const used = new Set<number>();
    for (let j = list.length - 1; j > 0; j--) {
      if (used.has(j)) continue;
      const b = list[j];
      const tol = (Number.isFinite(a[b.index]) ? a[b.index] : b.price * 0.001) * tolAtr;
      const touches = [b];
      for (let i = j - 1; i >= 0 && b.index - list[i].index <= maxGap; i--) {
        const s = list[i];
        if (Math.abs(s.price - b.price) > tol) continue;
        // Nothing in between may trade through the level.
        const lvl = kind === 'high' ? Math.max(s.price, b.price) : Math.min(s.price, b.price);
        let clean = true;
        for (let k = s.index + 1; k < b.index; k++) {
          if (kind === 'high' ? candles[k].high > lvl : candles[k].low < lvl) {
            clean = false;
            break;
          }
        }
        if (!clean) break;
        touches.unshift(s);
        used.add(i);
      }
      if (touches.length < 2) continue;
      const price = touches.reduce((acc, t) => acc + t.price, 0) / touches.length;
      const edge = kind === 'high' ? Math.max(...touches.map((t) => t.price)) : Math.min(...touches.map((t) => t.price));
      let sweptAt: number | null = null;
      for (let k = b.index + 1; k < candles.length; k++) {
        if (kind === 'high' ? candles[k].high > edge : candles[k].low < edge) {
          sweptAt = k;
          break;
        }
      }
      out.push({ kind: kind === 'high' ? 'EQH' : 'EQL', price, touches: touches.map((t) => t.index), sweptAt });
    }
  }
  out.sort((x, y) => y.touches[y.touches.length - 1] - x.touches[x.touches.length - 1]);
  return out.slice(0, limit);
}

export interface DealingRange {
  high: number;
  low: number;
  highIndex: number;
  lowIndex: number;
  equilibrium: number;
  /** Direction of the last leg: 'up' when the low came first. */
  leg: 'up' | 'down';
  /** OTE band (61.8–78.6 % retracement of the last leg). */
  ote: { from: number; to: number };
  /** Where the last close sits: premium (above EQ) or discount (below). */
  zone: 'premium' | 'discount' | 'equilibrium';
}

/** Premium / discount from the latest confirmed swing high and swing low. */
export function premiumDiscount(candles: readonly TaCandle[], opts: { left?: number; right?: number } = {}): DealingRange | null {
  const { left = 5, right = 5 } = opts;
  const sw = swings(candles, left, right);
  let hi: Swing | undefined;
  let lo: Swing | undefined;
  for (let i = sw.length - 1; i >= 0 && (!hi || !lo); i--) {
    if (sw[i].kind === 'high' && !hi) hi = sw[i];
    if (sw[i].kind === 'low' && !lo) lo = sw[i];
  }
  if (!hi || !lo || hi.price <= lo.price) return null;
  // Price may have extended the range since the swings were confirmed.
  let high = hi.price;
  let low = lo.price;
  let highIndex = hi.index;
  let lowIndex = lo.index;
  for (let k = Math.min(hi.index, lo.index) + 1; k < candles.length; k++) {
    if (candles[k].high > high) {
      high = candles[k].high;
      highIndex = k;
    }
    if (candles[k].low < low) {
      low = candles[k].low;
      lowIndex = k;
    }
  }
  const range = high - low;
  const leg: 'up' | 'down' = lowIndex < highIndex ? 'up' : 'down';
  const equilibrium = low + range / 2;
  const ote =
    leg === 'up'
      ? { from: high - range * 0.786, to: high - range * 0.618 }
      : { from: low + range * 0.618, to: low + range * 0.786 };
  const last = candles[candles.length - 1]?.close ?? equilibrium;
  const eqBand = range * 0.02;
  const zone = Math.abs(last - equilibrium) <= eqBand ? 'equilibrium' : last > equilibrium ? 'premium' : 'discount';
  return { high, low, highIndex, lowIndex, equilibrium, leg, ote, zone };
}
