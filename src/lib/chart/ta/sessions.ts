/**
 * Sessions, ICT killzones, opening gaps (NWOG / NDOG) and VWAP σ bands.
 *
 * Shared, dependency-free maths: Trading OS (`packages/trading-core/src/ta`)
 * and AXE Companion (`src/lib/chart/ta`) carry byte-identical copies, pinned
 * by `parity/manifest.json`. Change it in both apps.
 *
 * All clock windows are in New York time by default (ICT convention), so they
 * follow US daylight saving automatically.
 */

export type SessionBar = { timestamp: number; open: number; high: number; low: number; close: number; volume?: number | null };

/** A clock window in minutes after local midnight; `end < start` wraps past midnight. */
export type SessionWindow = {
  name: string;
  start: number;
  end: number;
  /** Display colour "r,g,b" (LuxAlgo defaults), shared so both apps match. */
  rgb: string;
};

const hm = (h: number, m = 0) => h * 60 + m;

/** Trading sessions (New York time). */
export const SESSIONS: readonly SessionWindow[] = [
  { name: 'Asia', start: hm(19), end: hm(4), rgb: '233,30,99' },
  { name: 'London', start: hm(3), end: hm(12), rgb: '33,87,243' },
  { name: 'New York', start: hm(8), end: hm(17), rgb: '255,93,0' },
];

/** ICT killzones (New York time). */
export const KILLZONES: readonly SessionWindow[] = [
  { name: 'Asia', start: hm(20), end: hm(0), rgb: '33,150,243' },
  { name: 'London', start: hm(2), end: hm(5), rgb: '242,54,69' },
  { name: 'NY AM', start: hm(8, 30), end: hm(11), rgb: '8,153,129' },
  { name: 'NY Lunch', start: hm(12), end: hm(13), rgb: '250,204,21' },
  { name: 'NY PM', start: hm(13, 30), end: hm(16), rgb: '156,39,176' },
];

const HOUR = 3_600_000;
const DAY = 86_400_000;

/** ts → "local wall-clock ms" in `timeZone` (UTC offset cached per hour). */
function localClock(timeZone: string): (ts: number) => number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });
  const cache = new Map<number, number>();
  return (ts) => {
    const h = Math.floor(ts / HOUR);
    let off = cache.get(h);
    if (off === undefined) {
      const parts = fmt.formatToParts(new Date(h * HOUR));
      const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
      off = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - h * HOUR;
      cache.set(h, off);
    }
    return ts + off;
  };
}

/** Median spacing between bars (ms). */
export function barInterval(bars: readonly SessionBar[]): number {
  const d: number[] = [];
  for (let i = Math.max(1, bars.length - 200); i < bars.length; i++) d.push(bars[i].timestamp - bars[i - 1].timestamp);
  if (d.length === 0) return 0;
  d.sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)];
}

function inside(w: SessionWindow, minute: number): boolean {
  return w.start < w.end ? minute >= w.start && minute < w.end : minute >= w.start || minute < w.end;
}

export type SessionBox = {
  name: string;
  startIndex: number;
  endIndex: number;
  high: number;
  low: number;
  open: number;
  close: number;
  /** The session is still running on the last bar. */
  active: boolean;
};

/**
 * One box per occurrence of each window (high / low of the bars inside it),
 * newest `limit` per window. Empty on bars longer than an hour, where
 * intraday windows have no meaning.
 */
export function sessionBoxes(
  bars: readonly SessionBar[],
  windows: readonly SessionWindow[] = SESSIONS,
  opts: { timeZone?: string; limit?: number } = {},
): SessionBox[] {
  const { timeZone = 'America/New_York', limit = 3 } = opts;
  if (bars.length < 2 || barInterval(bars) > HOUR) return [];
  const clock = localClock(timeZone);
  const minutes = bars.map((b) => Math.floor((((clock(b.timestamp) % DAY) + DAY) % DAY) / 60_000));
  const out: SessionBox[] = [];
  for (const w of windows) {
    const boxes: SessionBox[] = [];
    let cur: SessionBox | null = null;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (!inside(w, minutes[i])) {
        cur = null;
        continue;
      }
      // A gap longer than 4 h (weekend / halt) starts a new box too.
      if (cur && b.timestamp - bars[i - 1].timestamp > 4 * HOUR) cur = null;
      if (!cur) {
        cur = { name: w.name, startIndex: i, endIndex: i, high: b.high, low: b.low, open: b.open, close: b.close, active: false };
        boxes.push(cur);
      } else {
        cur.endIndex = i;
        cur.high = Math.max(cur.high, b.high);
        cur.low = Math.min(cur.low, b.low);
        cur.close = b.close;
      }
    }
    if (cur && cur.endIndex === bars.length - 1) cur.active = true;
    out.push(...boxes.slice(-limit));
  }
  return out.sort((a, b) => a.startIndex - b.startIndex || a.name.localeCompare(b.name));
}

/** Display colours "r,g,b" for the opening gaps. */
export const GAP_RGB = { NWOG: '255,152,0', NDOG: '41,182,246' } as const;

export type OpeningGap = {
  kind: 'NWOG' | 'NDOG';
  /** First bar after the halt. */
  index: number;
  top: number;
  bottom: number;
  /** Consequent encroachment (midpoint). */
  ce: number;
};

/**
 * Opening gaps across trading halts: New Week Opening Gap (Friday close →
 * Sunday open, halt ≥ 24 h) and New Day Opening Gap (daily halt). Markets that
 * never halt (crypto) have none. Newest `limit` of each kind.
 */
export function openingGaps(bars: readonly SessionBar[], opts: { limit?: number } = {}): OpeningGap[] {
  const { limit = 3 } = opts;
  const step = barInterval(bars);
  if (bars.length < 2 || step <= 0 || step > HOUR * 4) return [];
  const week: OpeningGap[] = [];
  const day: OpeningGap[] = [];
  for (let i = 1; i < bars.length; i++) {
    const dt = bars[i].timestamp - bars[i - 1].timestamp;
    if (dt <= step * 1.5) continue;
    const prev = bars[i - 1].close;
    const open = bars[i].open;
    if (prev === open) continue;
    const top = Math.max(prev, open);
    const bottom = Math.min(prev, open);
    const gap: OpeningGap = { kind: dt >= DAY ? 'NWOG' : 'NDOG', index: i, top, bottom, ce: (top + bottom) / 2 };
    (gap.kind === 'NWOG' ? week : day).push(gap);
  }
  return [...week.slice(-limit), ...day.slice(-limit)].sort((a, b) => a.index - b.index);
}

export type VwapBands = { vwap: Array<number | null>; sd: Array<number | null> };

/**
 * Session-anchored VWAP and its volume-weighted standard deviation of the
 * typical price. The session rolls over at `rolloverHour` in `timeZone`
 * (17:00 New York = the FX / metals trading day). Bars without volume weigh 1.
 * Bands are `vwap ± k · sd`; `sd` is exactly 0 on the first bar of a session.
 */
export function vwapBands(
  bars: readonly SessionBar[],
  opts: { timeZone?: string; rolloverHour?: number } = {},
): VwapBands {
  const { timeZone = 'America/New_York', rolloverHour = 17 } = opts;
  const clock = localClock(timeZone);
  const vwap: Array<number | null> = [];
  const sd: Array<number | null> = [];
  let key = NaN;
  let sw = 0;
  let spv = 0;
  let sp2v = 0;
  let n = 0;
  for (const b of bars) {
    const k = Math.floor((clock(b.timestamp) - rolloverHour * HOUR) / DAY);
    if (k !== key) {
      key = k;
      sw = 0;
      spv = 0;
      sp2v = 0;
      n = 0;
    }
    const tp = (b.high + b.low + b.close) / 3;
    const v = b.volume != null && b.volume > 0 ? b.volume : 1;
    sw += v;
    spv += tp * v;
    sp2v += tp * tp * v;
    n += 1;
    if (!Number.isFinite(tp) || sw <= 0) {
      vwap.push(null);
      sd.push(null);
      continue;
    }
    const m = spv / sw;
    vwap.push(m);
    // σ is exactly 0 on a session's first bar (consumers use that to spot the reset).
    sd.push(n === 1 ? 0 : Math.sqrt(Math.max(0, sp2v / sw - m * m)));
  }
  return { vwap, sd };
}
