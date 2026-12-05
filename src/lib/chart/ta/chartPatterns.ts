/**
 * Classic chart patterns: double top / bottom, head & shoulders (and inverse),
 * triangles (ascending / descending / symmetrical), wedges (rising / falling),
 * channels (up / down), flags and pennants (bull / bear).
 *
 * Shared, dependency-free maths: Trading OS (`packages/trading-core/src/ta`)
 * and AXE Companion (`src/lib/chart/ta`) carry byte-identical copies, pinned
 * by `parity/manifest.json`. Meant to run once per candle set (not on pan):
 * O(pivots × window) after one O(n) pivot + ATR pass.
 *
 * Every pattern carries what the chart needs to draw it the LuxAlgo way:
 * an outline (pivot polyline and / or upper + lower trendlines), an optional
 * neckline, the breakout bar (first close through the neckline / boundary)
 * and a measured-move target projected from the breakout.
 */

export type ChartPatternBar = { high: number; low: number; close: number };

export type ChartPatternKind =
  | 'double_top'
  | 'double_bottom'
  | 'head_shoulders'
  | 'inverse_head_shoulders'
  | 'ascending_triangle'
  | 'descending_triangle'
  | 'symmetrical_triangle'
  | 'rising_wedge'
  | 'falling_wedge'
  | 'channel_up'
  | 'channel_down'
  | 'bull_flag'
  | 'bear_flag'
  | 'bull_pennant'
  | 'bear_pennant';

export type PatternPoint = { index: number; price: number };
export type PatternLine = { from: PatternPoint; to: PatternPoint };

export type ChartPattern = {
  kind: ChartPatternKind;
  label: string;
  short: string;
  /** Expected direction: from the pattern bias, or the breakout side once broken. */
  bullish: boolean;
  start: number;
  end: number;
  /** Pivot polyline (double tops, head & shoulders). */
  points: PatternPoint[];
  upper: PatternLine | null;
  lower: PatternLine | null;
  neckline: PatternLine | null;
  /** Flag / pennant pole. */
  pole: PatternLine | null;
  /** First close through the neckline / boundary, if any. */
  breakout: PatternPoint | null;
  /** Measured move: projected from the breakout (or the pattern end if not broken yet). */
  target: { from: PatternPoint; price: number; height: number };
};

export const CHART_PATTERN_LABEL: Record<ChartPatternKind, [label: string, short: string]> = {
  double_top: ['Double Top', 'DT'],
  double_bottom: ['Double Bottom', 'DB'],
  head_shoulders: ['Head & Shoulders', 'H&S'],
  inverse_head_shoulders: ['Inverse H&S', 'iH&S'],
  ascending_triangle: ['Ascending Triangle', 'Asc △'],
  descending_triangle: ['Descending Triangle', 'Desc △'],
  symmetrical_triangle: ['Symmetrical Triangle', 'Sym △'],
  rising_wedge: ['Rising Wedge', 'R Wedge'],
  falling_wedge: ['Falling Wedge', 'F Wedge'],
  channel_up: ['Channel Up', 'Ch ↑'],
  channel_down: ['Channel Down', 'Ch ↓'],
  bull_flag: ['Bull Flag', 'Flag'],
  bear_flag: ['Bear Flag', 'Flag'],
  bull_pennant: ['Bull Pennant', 'Pennant'],
  bear_pennant: ['Bear Pennant', 'Pennant'],
};

type Pivot = { index: number; price: number; high: boolean };

export type ChartPatternOptions = {
  /** Pivot strength (bars each side). */
  pivot?: number;
  /** Bars after the pattern end searched for a breakout. */
  breakoutBars?: number;
  /** Max patterns returned (most recent kept). */
  limit?: number;
};

/** Simple 14-bar mean true range at every bar (seeded with the running mean). */
function atrSeries(bars: readonly ChartPatternBar[], period = 14): number[] {
  const out: number[] = new Array(bars.length).fill(0);
  let sum = 0;
  const tr: number[] = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const pc = i > 0 ? bars[i - 1].close : b.close;
    const t = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
    tr.push(t);
    sum += t;
    if (tr.length > period) sum -= tr[tr.length - 1 - period];
    out[i] = sum / Math.min(tr.length, period);
  }
  return out;
}

/** Alternating zigzag of swing highs / lows (strength `n` each side). */
export function zigzagPivots(bars: readonly ChartPatternBar[], n = 4): Pivot[] {
  const raw: Pivot[] = [];
  for (let i = n; i < bars.length - n; i++) {
    let hi = true;
    let lo = true;
    for (let k = i - n; k <= i + n && (hi || lo); k++) {
      if (k === i) continue;
      if (bars[k].high > bars[i].high || (k < i && bars[k].high === bars[i].high)) hi = false;
      if (bars[k].low < bars[i].low || (k < i && bars[k].low === bars[i].low)) lo = false;
    }
    if (hi) raw.push({ index: i, price: bars[i].high, high: true });
    if (lo) raw.push({ index: i, price: bars[i].low, high: false });
  }
  const out: Pivot[] = [];
  for (const p of raw) {
    const last = out[out.length - 1];
    if (last && last.high === p.high) {
      if (p.high ? p.price > last.price : p.price < last.price) out[out.length - 1] = p;
      continue;
    }
    if (last && last.index === p.index) continue;
    out.push(p);
  }
  return out;
}

const lineAt = (l: PatternLine, i: number) =>
  l.to.index === l.from.index ? l.from.price : l.from.price + ((l.to.price - l.from.price) * (i - l.from.index)) / (l.to.index - l.from.index);
const slopeOf = (l: PatternLine) => (l.to.index === l.from.index ? 0 : (l.to.price - l.from.price) / (l.to.index - l.from.index));
const pt = (p: { index: number; price: number }): PatternPoint => ({ index: p.index, price: p.price });

/** First close beyond `level(i)` (above when `up`) in (from, from + bars], stopping if `invalid(i)` hits first. */
function findBreakout(
  bars: readonly ChartPatternBar[],
  from: number,
  maxBars: number,
  level: (i: number) => number,
  up: boolean,
  invalid?: (i: number) => boolean,
): PatternPoint | null {
  const last = Math.min(bars.length - 1, from + maxBars);
  for (let i = from + 1; i <= last; i++) {
    if (invalid?.(i)) return null;
    const c = bars[i].close;
    if (up ? c > level(i) : c < level(i)) return { index: i, price: c };
  }
  return null;
}

function make(
  kind: ChartPatternKind,
  bullish: boolean,
  parts: Partial<Pick<ChartPattern, 'points' | 'upper' | 'lower' | 'neckline' | 'pole'>> & { start: number; end: number },
  breakout: PatternPoint | null,
  height: number,
  endLevel: number,
): ChartPattern {
  const [label, short] = CHART_PATTERN_LABEL[kind];
  const from = breakout ?? { index: parts.end, price: endLevel };
  return {
    kind,
    label,
    short,
    bullish,
    start: parts.start,
    end: parts.end,
    points: parts.points ?? [],
    upper: parts.upper ?? null,
    lower: parts.lower ?? null,
    neckline: parts.neckline ?? null,
    pole: parts.pole ?? null,
    breakout,
    target: { from, price: bullish ? from.price + height : from.price - height, height },
  };
}

function doubles(bars: readonly ChartPatternBar[], pv: Pivot[], atr: number[], bo: number): ChartPattern[] {
  const out: ChartPattern[] = [];
  for (let j = 2; j < pv.length; j++) {
    const [a, m, b] = [pv[j - 2], pv[j - 1], pv[j]];
    const top = a.high;
    const span = b.index - a.index;
    if (span < 8 || span > 120) continue;
    const vol = atr[b.index] || 1e-9;
    const height = top ? Math.min(a.price, b.price) - m.price : m.price - Math.max(a.price, b.price);
    if (height < 1.5 * vol) continue;
    const tol = Math.max(0.6 * vol, 0.15 * height);
    if (Math.abs(a.price - b.price) > tol) continue;
    // A third touch of the level (before or after) makes it a range / triangle, not a double.
    const near = (q: Pivot | undefined) => q != null && Math.abs(q.price - (a.price + b.price) / 2) <= tol;
    if (near(pv[j - 4]) || near(pv[j + 2])) continue;
    const extreme = top ? Math.max(a.price, b.price) : Math.min(a.price, b.price);
    const breakout = findBreakout(bars, b.index, bo, () => m.price, !top, (i) => (top ? bars[i].high > extreme : bars[i].low < extreme));
    const end = breakout ? breakout.index : Math.min(bars.length - 1, b.index + 3);
    out.push(
      make(
        top ? 'double_top' : 'double_bottom',
        !top,
        { start: a.index, end, points: [pt(a), pt(m), pt(b)], neckline: { from: { index: a.index, price: m.price }, to: { index: end, price: m.price } } },
        breakout,
        height,
        m.price,
      ),
    );
  }
  return out;
}

function headShoulders(bars: readonly ChartPatternBar[], pv: Pivot[], atr: number[], bo: number): ChartPattern[] {
  const out: ChartPattern[] = [];
  for (let j = 4; j < pv.length; j++) {
    const [ls, l1, hd, l2, rs] = pv.slice(j - 4, j + 1);
    const top = ls.high;
    const s = top ? 1 : -1;
    if (rs.index - ls.index > 160) continue;
    const vol = atr[rs.index] || 1e-9;
    if (s * (hd.price - ls.price) <= 0.3 * vol || s * (hd.price - rs.price) <= 0.3 * vol) continue;
    const neck: PatternLine = { from: pt(l1), to: pt(l2) };
    const height = s * (hd.price - lineAt(neck, hd.index));
    if (height < 2 * vol) continue;
    // Shoulders roughly level and clearly below the head; neckline not steep.
    if (Math.abs(ls.price - rs.price) > 0.5 * height) continue;
    if (s * (ls.price - lineAt(neck, ls.index)) < 0.3 * height || s * (rs.price - lineAt(neck, rs.index)) < 0.3 * height) continue;
    if (Math.abs(slopeOf(neck)) * (rs.index - ls.index) > 0.6 * height) continue;
    const breakout = findBreakout(bars, rs.index, bo, (i) => lineAt(neck, i), !top, (i) => (top ? bars[i].high > hd.price : bars[i].low < hd.price));
    const end = breakout ? breakout.index : Math.min(bars.length - 1, rs.index + 3);
    out.push(
      make(
        top ? 'head_shoulders' : 'inverse_head_shoulders',
        !top,
        {
          start: ls.index,
          end,
          points: [pt(ls), pt(l1), pt(hd), pt(l2), pt(rs)],
          neckline: { from: { index: ls.index, price: lineAt(neck, ls.index) }, to: { index: end, price: lineAt(neck, end) } },
        },
        breakout,
        height,
        lineAt(neck, end),
      ),
    );
  }
  return out;
}

type Fit = { upper: PatternLine; lower: PatternLine; su: number; sl: number; w0: number; w1: number };

/** Upper / lower trendlines through the window's first and last highs / lows; every pivot and close must respect them. */
function fitLines(bars: readonly ChartPatternBar[], win: Pivot[], vol: number): Fit | null {
  const hs = win.filter((p) => p.high);
  const ls = win.filter((p) => !p.high);
  if (hs.length < 2 || ls.length < 2) return null;
  const upper: PatternLine = { from: pt(hs[0]), to: pt(hs[hs.length - 1]) };
  const lower: PatternLine = { from: pt(ls[0]), to: pt(ls[ls.length - 1]) };
  const tol = 0.6 * vol;
  for (const p of hs) if (Math.abs(p.price - lineAt(upper, p.index)) > tol) return null;
  for (const p of ls) if (Math.abs(p.price - lineAt(lower, p.index)) > tol) return null;
  const a = win[0].index;
  const b = win[win.length - 1].index;
  for (let i = a; i <= b; i++) {
    const c = bars[i].close;
    if (c > lineAt(upper, i) + tol || c < lineAt(lower, i) - tol) return null;
  }
  // Width where both lines are established (the later first touch) and at the window end.
  const s0 = Math.max(hs[0].index, ls[0].index);
  const w0 = lineAt(upper, s0) - lineAt(lower, s0);
  const w1 = lineAt(upper, b) - lineAt(lower, b);
  if (w0 <= 0 || w1 <= 0) return null;
  // Each line runs from its own first touch to the window end (no backward extrapolation).
  return {
    upper: { from: pt(hs[0]), to: { index: b, price: lineAt(upper, b) } },
    lower: { from: pt(ls[0]), to: { index: b, price: lineAt(lower, b) } },
    su: slopeOf(upper),
    sl: slopeOf(lower),
    w0,
    w1,
  };
}

function classify(f: Fit, vol: number): ChartPatternKind | null {
  const flat = 0.03 * vol;
  const up = (s: number) => s > flat;
  const dn = (s: number) => s < -flat;
  const fl = (s: number) => !up(s) && !dn(s);
  const converging = f.w1 < 0.75 * f.w0;
  const parallel = f.w1 >= 0.75 * f.w0 && f.w1 <= 1.33 * f.w0;
  if (converging) {
    if (fl(f.su) && up(f.sl)) return 'ascending_triangle';
    if (dn(f.su) && fl(f.sl)) return 'descending_triangle';
    if (dn(f.su) && up(f.sl)) return 'symmetrical_triangle';
    if (up(f.su) && up(f.sl)) return 'rising_wedge';
    if (dn(f.su) && dn(f.sl)) return 'falling_wedge';
    return null;
  }
  if (parallel) {
    if (up(f.su) && up(f.sl)) return 'channel_up';
    if (dn(f.su) && dn(f.sl)) return 'channel_down';
  }
  return null;
}

const BIAS: Partial<Record<ChartPatternKind, boolean>> = {
  ascending_triangle: true,
  descending_triangle: false,
  rising_wedge: false,
  falling_wedge: true,
  channel_up: true,
  channel_down: false,
};

function geometric(bars: readonly ChartPatternBar[], pv: Pivot[], atr: number[], bo: number): ChartPattern[] {
  const out: ChartPattern[] = [];
  for (let j = 3; j < pv.length; j++) {
    for (const len of [6, 5, 4]) {
      if (j - len + 1 < 0) continue;
      const win = pv.slice(j - len + 1, j + 1);
      const a = win[0].index;
      const b = win[win.length - 1].index;
      if (b - a < 12 || b - a > 150) continue;
      const vol = atr[b] || 1e-9;
      const f = fitLines(bars, win, vol);
      if (!f || f.w0 < 1.5 * vol) continue;
      const kind = classify(f, vol);
      if (!kind) continue;
      const tol = 0.25 * vol;
      const upB = findBreakout(bars, b, bo, (i) => lineAt(f.upper, i) + tol, true);
      const dnB = findBreakout(bars, b, bo, (i) => lineAt(f.lower, i) - tol, false);
      const breakout = upB && (!dnB || upB.index < dnB.index) ? upB : dnB;
      const bullish = breakout ? breakout === upB : (BIAS[kind] ?? bars[b].close >= (lineAt(f.upper, b) + lineAt(f.lower, b)) / 2);
      const end = breakout ? breakout.index : b;
      const ext = (l: PatternLine): PatternLine => ({ from: l.from, to: { index: end, price: lineAt(l, end) } });
      const height = kind.startsWith('channel') ? f.w1 : f.w0;
      out.push(make(kind, bullish, { start: a, end, upper: ext(f.upper), lower: ext(f.lower) }, breakout, height, bullish ? lineAt(f.upper, end) : lineAt(f.lower, end)));
      break;
    }
  }
  return out;
}

function flags(bars: readonly ChartPatternBar[], pv: Pivot[], atr: number[], bo: number): ChartPattern[] {
  const out: ChartPattern[] = [];
  for (let j = 0; j < pv.length; j++) {
    const p = pv[j];
    const bull = p.high;
    const vol = atr[p.index] || 1e-9;
    // Pole: the strongest move into the pivot over the previous 3–15 bars.
    const far = (k: number) => (bull ? bars[k].low : bars[k].high);
    let base = -1;
    for (let k = Math.max(0, p.index - 15); k <= p.index - 3; k++) if (base < 0 || (bull ? far(k) < far(base) : far(k) > far(base))) base = k;
    if (base < 0) continue;
    const basePrice = far(base);
    const pole = Math.abs(p.price - basePrice);
    if (pole < 4 * vol) continue;
    // Consolidation: the next pivots within 30 bars, starting at the pole top.
    const win: Pivot[] = [p];
    for (let k = j + 1; k < pv.length && pv[k].index - p.index <= 30 && win.length < 5; k++) win.push(pv[k]);
    if (win.length < 4) continue;
    const depth = Math.max(...win.map((w) => Math.abs(p.price - w.price)));
    if (depth > 0.5 * pole) continue;
    const f = fitLines(bars, win, vol);
    if (!f) continue;
    const s = bull ? 1 : -1;
    let kind: ChartPatternKind | null = null;
    if (f.w1 < 0.7 * f.w0 && f.su <= 0.02 * vol && f.sl >= -0.02 * vol) kind = bull ? 'bull_pennant' : 'bear_pennant';
    else if (f.w1 <= 1.4 * f.w0 && s * f.su <= 0.02 * vol && s * f.sl <= 0.02 * vol) kind = bull ? 'bull_flag' : 'bear_flag';
    if (!kind) continue;
    const b = win[win.length - 1].index;
    const edge = bull ? f.upper : f.lower;
    const breakout = findBreakout(bars, b, bo, (i) => lineAt(edge, i), bull, (i) => (bull ? bars[i].close < lineAt(f.lower, i) : bars[i].close > lineAt(f.upper, i)));
    const end = breakout ? breakout.index : b;
    const ext = (l: PatternLine): PatternLine => ({ from: l.from, to: { index: end, price: lineAt(l, end) } });
    out.push(
      make(
        kind,
        bull,
        { start: base, end, upper: ext(f.upper), lower: ext(f.lower), pole: { from: { index: base, price: basePrice }, to: pt(p) } },
        breakout,
        pole,
        lineAt(edge, end),
      ),
    );
  }
  return out;
}

const RANK: Record<ChartPatternKind, number> = {
  head_shoulders: 6,
  inverse_head_shoulders: 6,
  bull_flag: 5,
  bear_flag: 5,
  bull_pennant: 5,
  bear_pennant: 5,
  double_top: 4,
  double_bottom: 4,
  ascending_triangle: 2,
  descending_triangle: 2,
  symmetrical_triangle: 2,
  rising_wedge: 2,
  falling_wedge: 2,
  channel_up: 1,
  channel_down: 1,
};

/**
 * All chart patterns on `bars`, de-duplicated: a pattern overlapping (by more
 * than half of the shorter one) an already kept pattern of higher rank — or of
 * equal rank that ends later — is dropped. Most recent `limit` returned, by start.
 */
export function chartPatterns(bars: readonly ChartPatternBar[], opts: ChartPatternOptions = {}): ChartPattern[] {
  const { pivot = 4, breakoutBars = 40, limit = 8 } = opts;
  if (bars.length < 30) return [];
  const atr = atrSeries(bars);
  const pv = zigzagPivots(bars, pivot);
  const all = [
    ...headShoulders(bars, pv, atr, breakoutBars),
    ...doubles(bars, pv, atr, breakoutBars),
    ...flags(bars, pv, atr, breakoutBars),
    ...geometric(bars, pv, atr, breakoutBars),
  ];
  all.sort((x, y) => RANK[y.kind] - RANK[x.kind] || y.end - x.end || y.start - x.start);
  const kept: ChartPattern[] = [];
  for (const c of all) {
    const clash = kept.some((k) => {
      const ov = Math.min(k.end, c.end) - Math.max(k.start, c.start);
      return ov > 0.5 * Math.min(k.end - k.start, c.end - c.start);
    });
    if (!clash) kept.push(c);
  }
  kept.sort((x, y) => y.end - x.end || x.start - y.start);
  return kept.slice(0, limit).sort((x, y) => x.start - y.start || x.end - y.end);
}
