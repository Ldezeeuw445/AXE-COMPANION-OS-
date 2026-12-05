"use client";

import type { ChartCanvasHandle } from "@/components/chart/ChartCanvas";
import { equalHighsLows, premiumDiscount, type EqualLevel, type DealingRange } from "@/lib/chart/ta/liquidity";
import { liquiditySweeps, midnightOpen, previousPeriodLevels, swingPoints, type LevelBar } from "@/lib/chart/ta/levels";
import {
  GAP_RGB,
  ICT_MACROS,
  KILLZONES,
  SESSIONS,
  barInterval,
  ictMacros,
  openingGaps,
  sessionBoxes,
  vwapBands,
  type OpeningGap,
  type SessionBox,
  type SessionWindow,
  type VwapBands,
} from "@/lib/chart/ta/sessions";
import { layoutLabels } from "@/lib/chart/ta/labelLayout";
import { candlePatterns, macdDivergences, rsiDivergences, type CandlePattern, type Divergence } from "@/lib/chart/ta/patterns";
import { chartPatterns, type ChartPattern } from "@/lib/chart/ta/chartPatterns";
import { trendlinesWithBreaks, type Trendline, type TrendBreak } from "@/lib/chart/ta/trendlines";

/**
 * Batches 1–2 (liquidity & ranges, sessions & VWAP σ) in the LuxAlgo look
 * Trading OS uses: faded zones, thin lines from the anchor bar, bordered pills
 * on the right rail, session / killzone boxes and VWAP σ bands. The numbers
 * come from the shared `@/lib/chart/ta` modules, byte-identical to Trading
 * OS's `packages/trading-core/src/ta` (pinned by `ta/parity/taParity.test.ts`).
 *
 * `computeLuxData` runs once per candle set; `buildLuxGeometry` only maps it
 * to pixels, so panning does not redo the maths.
 */

export type LuxFlags = {
  sweeps?: boolean;
  equalHL?: boolean;
  premiumDiscount?: boolean;
  pwhl?: boolean;
  pmhl?: boolean;
  midnightOpen?: boolean;
  sessions?: boolean;
  killzones?: boolean;
  openingGaps?: boolean;
  vwapBands?: boolean;
  rsiDivergence?: boolean;
  macdDivergence?: boolean;
  candlePatterns?: boolean;
  chartPatterns?: boolean;
  autoTrendlines?: boolean;
  trendlineBreaks?: boolean;
  ictMacros?: boolean;
};

export type LuxColors = {
  bull: string;
  bear: string;
  bullFill: string;
  bearFill: string;
  eq: string;
  ote: string;
  oteFill: string;
  week: string;
  month: string;
  open: string;
  vwap: string;
  pillBg: string;
};

type RawCandle = { time: string; open: number | string; high: number | string; low: number | string; close: number | string; tickVolume?: number | string | null; volume?: number | string | null };

export type LuxData = {
  /** Chart time (seconds) per bar. */
  times: number[];
  bars: LevelBar[];
  flags: LuxFlags;
  sweeps: ReturnType<typeof liquiditySweeps>;
  equal: EqualLevel[];
  range: DealingRange | null;
  week: ReturnType<typeof previousPeriodLevels>;
  month: ReturnType<typeof previousPeriodLevels>;
  midnight: ReturnType<typeof midnightOpen>;
  sessions: Array<SessionBox & { rgb: string; killzone: boolean; macro?: boolean; label?: string }>;
  gaps: OpeningGap[];
  vwap: VwapBands | null;
  divergences: Array<{ osc: "RSI" | "MACD"; d: Divergence }>;
  patterns: CandlePattern[];
  chartPatterns: ChartPattern[];
  trendlines: Trendline[];
  trendBreaks: TrendBreak[];
};

type LuxLevel = {
  key: string;
  x0: number;
  y: number;
  label: string;
  color: string;
  dashed?: boolean;
  zoneY?: number;
  zoneFill?: string;
};
type LuxSweep = { key: string; x0: number; x1: number; y: number; wickY: number; bullish: boolean };
type LuxBox = { key: string; x0: number; x1: number; yTop: number; yBot: number; label: string; rgb: string; killzone: boolean; macro?: boolean };
type LuxTrendline = { key: string; x1: number; y1: number; x2: number; y2: number; upper: boolean; active: boolean };
type LuxDiv = { key: string; x1: number; y1: number; x2: number; y2: number; bullish: boolean; hidden: boolean; label: string };
type LuxTag = { key: string; x: number; y: number; text: string; bullish: boolean | null; below: boolean };
/** Chart pattern geometry (batch 4), same pieces as Trading OS's `tosLuxChartPattern` template. */
type LuxSeg = { x1: number; y1: number; x2: number; y2: number };
type LuxChartPattern = {
  key: string;
  bullish: boolean;
  label: string;
  poly: Array<{ x: number; y: number }>;
  upper: LuxSeg | null;
  lower: LuxSeg | null;
  fill: string | null;
  neck: LuxSeg | null;
  pole: LuxSeg | null;
  breakout: { x: number; y: number } | null;
  target: { x: number; y: number; w: number; h: number; ty: number } | null;
  labelX: number;
  labelY: number;
};
type LuxVwap = { line: string; u1: string; d1: string; u2: string; d2: string; fill1: string; fill2: string; lastY: number | null };

export type LuxGeometry = { levels: LuxLevel[]; sweeps: LuxSweep[]; boxes: LuxBox[]; vwap: LuxVwap | null; divs: LuxDiv[]; tags: LuxTag[]; charts: LuxChartPattern[]; trends: LuxTrendline[] };

export const EMPTY_LUX: LuxGeometry = { levels: [], sweeps: [], boxes: [], vwap: null, divs: [], tags: [], charts: [], trends: [] };
const fmt = (p: number) => (Math.abs(p) >= 100 ? p.toFixed(2) : p.toFixed(5).replace(/0+$/, "").replace(/\.$/, ""));

export function anyLuxFlag(f: LuxFlags): boolean {
  return Boolean(f.sweeps || f.equalHL || f.premiumDiscount || f.pwhl || f.pmhl || f.midnightOpen || f.sessions || f.killzones || f.openingGaps || f.vwapBands || f.rsiDivergence || f.macdDivergence || f.candlePatterns || f.chartPatterns || f.autoTrendlines || f.trendlineBreaks || f.ictMacros);
}

export function computeLuxData(candles: readonly RawCandle[], flags: LuxFlags): LuxData | null {
  if (!anyLuxFlag(flags)) return null;
  const bars: LevelBar[] = [];
  const times: number[] = [];
  const volumes: Array<number | null> = [];
  for (const c of candles) {
    const ms = Date.parse(c.time);
    const bar = { timestamp: ms, open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close) };
    if (!Number.isFinite(ms) || ![bar.high, bar.low, bar.close].every(Number.isFinite)) continue;
    bars.push(bar);
    times.push(Math.floor(ms / 1000));
    const v = Number(c.tickVolume ?? c.volume ?? NaN);
    volumes.push(Number.isFinite(v) ? v : null);
  }
  if (bars.length < 3) return null;
  // ICT macros: above 15 m they are one bar wide and side by side — newest occurrence only, colour-coded boxes without labels.
  const macros = () => {
    if (!flags.ictMacros) return [];
    const fine = barInterval(bars) <= 15 * 60_000;
    const rgb = new Map(ICT_MACROS.map((w) => [w.name, w.rgb]));
    return ictMacros(bars, ICT_MACROS, { limit: fine ? 2 : 1 }).map((b) => ({
      ...b,
      endIndex: Math.min(bars.length - 1, b.endIndex + 1),
      rgb: rgb.get(b.name) ?? "255,193,7",
      killzone: false,
      macro: true,
      label: fine ? b.name.replace(" Macro", "") : "",
    }));
  };
  const trend = flags.autoTrendlines || flags.trendlineBreaks ? trendlinesWithBreaks(bars) : null;
  const tag = (windows: readonly SessionWindow[], killzone: boolean) => {
    const rgb = new Map(windows.map((w) => [w.name, w.rgb]));
    return sessionBoxes(bars, windows).map((b) => ({ ...b, rgb: rgb.get(b.name) ?? "34,211,238", killzone }));
  };
  return {
    times,
    bars,
    flags,
    sweeps: flags.sweeps ? liquiditySweeps(bars, swingPoints(bars, 3)) : [],
    equal: flags.equalHL ? equalHighsLows(bars).filter((l) => l.sweptAt == null) : [],
    range: flags.premiumDiscount ? premiumDiscount(bars) : null,
    week: flags.pwhl ? previousPeriodLevels(bars, "week") : null,
    month: flags.pmhl ? previousPeriodLevels(bars, "month") : null,
    midnight: flags.midnightOpen ? midnightOpen(bars) : null,
    sessions: [...(flags.sessions ? tag(SESSIONS, false) : []), ...(flags.killzones ? tag(KILLZONES, true) : []), ...macros()],
    gaps: flags.openingGaps ? openingGaps(bars) : [],
    vwap: flags.vwapBands ? vwapBands(bars.map((b, i) => ({ ...b, volume: volumes[i] }))) : null,
    divergences: [
      ...(flags.rsiDivergence ? rsiDivergences(bars).map((d) => ({ osc: "RSI" as const, d })) : []),
      ...(flags.macdDivergence ? macdDivergences(bars).map((d) => ({ osc: "MACD" as const, d })) : []),
    ],
    patterns: flags.candlePatterns ? candlePatterns(bars) : [],
    chartPatterns: flags.chartPatterns ? chartPatterns(bars) : [],
    trendlines: flags.autoTrendlines && trend ? trend.lines : [],
    trendBreaks: flags.trendlineBreaks && trend ? trend.breaks : [],
  };
}

export function buildLuxGeometry(data: LuxData | null, handle: ChartCanvasHandle, colors: LuxColors): LuxGeometry {
  if (!data) return EMPTY_LUX;
  const { times, bars } = data;
  const xAt = (i: number) => handle.timeToCoordinate(times[Math.max(0, Math.min(times.length - 1, i))]);
  const yAt = (p: number) => handle.priceToCoordinate(p);
  const levels: LuxLevel[] = [];
  const push = (key: string, index: number, price: number, label: string, color: string, extra: Partial<LuxLevel> = {}) => {
    const y = yAt(price);
    if (y == null) return;
    levels.push({ key, x0: xAt(index) ?? 0, y, label, color, ...extra });
  };
  const zone = (key: string, index: number, from: number, to: number, label: string, color: string, fill: string, dashed = false) => {
    const y = yAt(to);
    const zoneY = yAt(from);
    if (y == null || zoneY == null) return;
    levels.push({ key, x0: xAt(index) ?? 0, y, label, color, zoneY, zoneFill: fill, dashed });
  };

  if (data.month) {
    push("pmh", 0, data.month.high, `P${data.month.label}H`, colors.month);
    push("pml", 0, data.month.low, `P${data.month.label}L`, colors.month);
  }
  if (data.week) {
    push("pwh", 0, data.week.high, `P${data.week.label}H`, colors.week);
    push("pwl", 0, data.week.low, `P${data.week.label}L`, colors.week);
  }
  const r = data.range;
  if (r) {
    const span = r.high - r.low;
    const x0 = Math.min(r.highIndex, r.lowIndex);
    zone("premium", x0, r.high - span * 0.05, r.high, "Premium", colors.bear, colors.bearFill);
    push("eq", x0, r.equilibrium, `EQ ${fmt(r.equilibrium)}`, colors.eq, { dashed: true });
    zone("ote", x0, Math.min(r.ote.from, r.ote.to), Math.max(r.ote.from, r.ote.to), "OTE", colors.ote, colors.oteFill, true);
    zone("discount", x0, r.low + span * 0.05, r.low, "Discount", colors.bull, colors.bullFill);
  }
  for (const lvl of data.equal) {
    push(`${lvl.kind}-${lvl.touches[0]}`, lvl.touches[0], lvl.price, `${lvl.kind} ×${lvl.touches.length}`, lvl.kind === "EQH" ? colors.bear : colors.bull, { dashed: true });
  }
  if (data.midnight) push("midnight", data.midnight.index, data.midnight.price, `NY 00:00 ${fmt(data.midnight.price)}`, colors.open, { dashed: true });
  for (const g of data.gaps) {
    const c = GAP_RGB[g.kind];
    zone(`gap-${g.kind}-${g.index}`, g.index, g.bottom, g.top, `${g.kind} ${fmt(g.ce)}`, `rgba(${c},0.95)`, `rgba(${c},0.2)`);
    push(`gapce-${g.kind}-${g.index}`, g.index, g.ce, "", `rgba(${c},0.75)`, { dashed: true });
  }

  const sweeps: LuxSweep[] = [];
  for (const s of data.sweeps) {
    const x0 = xAt(s.swingIndex);
    const x1 = xAt(s.index);
    const y = yAt(s.swingPrice);
    const wickY = yAt(s.price);
    if (x0 == null || x1 == null || y == null || wickY == null) continue;
    sweeps.push({ key: `sw-${s.index}-${s.swingIndex}`, x0, x1, y, wickY, bullish: s.bullish });
  }

  const boxes: LuxBox[] = [];
  for (const b of data.sessions) {
    const x0 = xAt(b.startIndex);
    const x1 = xAt(b.endIndex);
    const yTop = yAt(b.high);
    const yBot = yAt(b.low);
    if (x0 == null || x1 == null || yTop == null || yBot == null) continue;
    const label = b.macro ? (b.label ?? "") : b.killzone ? `${b.name} KZ` : b.name;
    boxes.push({ key: `${b.macro ? "macro" : b.killzone ? "kz" : "ses"}-${b.name}-${b.startIndex}`, x0, x1, yTop, yBot, label, rgb: b.rgb, killzone: b.killzone, macro: b.macro });
  }

  let vwap: LuxVwap | null = null;
  if (data.vwap) {
    const { vwap: vw, sd } = data.vwap;
    const segs: Array<Array<{ x: number; m: number; s: number }>> = [];
    let seg: Array<{ x: number; m: number; s: number }> = [];
    for (let i = 0; i < bars.length; i++) {
      const m = vw[i];
      const s = sd[i];
      // σ is exactly 0 on a session's first bar: start a new segment (LuxAlgo-style break).
      if (s === 0 && seg.length) {
        segs.push(seg);
        seg = [];
      }
      if (m == null || s == null) continue;
      const x = xAt(i);
      if (x == null) continue;
      seg.push({ x, m, s });
    }
    if (seg.length) segs.push(seg);
    const path = (k: number) =>
      segs
        .map((pts) => pts.map((p, j) => `${j ? "L" : "M"}${p.x.toFixed(1)},${(yAt(p.m + k * p.s) ?? 0).toFixed(1)}`).join(""))
        .join("");
    const area = (a: number, b: number) =>
      segs
        .filter((pts) => pts.length > 1)
        .map((pts) => {
          const top = pts.map((p, j) => `${j ? "L" : "M"}${p.x.toFixed(1)},${(yAt(p.m + a * p.s) ?? 0).toFixed(1)}`).join("");
          const bot = [...pts].reverse().map((p) => `L${p.x.toFixed(1)},${(yAt(p.m + b * p.s) ?? 0).toFixed(1)}`).join("");
          return `${top}${bot}Z`;
        })
        .join("");
    const last = segs.at(-1)?.at(-1);
    vwap = {
      line: path(0),
      u1: path(1),
      d1: path(-1),
      u2: path(2),
      d2: path(-2),
      fill1: area(1, -1),
      fill2: `${area(2, 1)}${area(-1, -2)}`,
      lastY: last ? yAt(last.m) : null,
    };
  }
  const divs: LuxDiv[] = [];
  for (const { osc, d } of data.divergences) {
    const x1 = xAt(d.from.index);
    const x2 = xAt(d.to.index);
    const y1 = yAt(d.from.price);
    const y2 = yAt(d.to.price);
    if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
    divs.push({ key: `div-${osc}-${d.from.index}-${d.to.index}-${d.bullish}`, x1, y1, x2, y2, bullish: d.bullish, hidden: d.kind === "hidden", label: `${osc} ${d.kind === "hidden" ? "H " : ""}${d.bullish ? "Bull" : "Bear"}` });
  }
  const tags: LuxTag[] = [];
  for (const p of data.patterns) {
    const x = xAt(p.index);
    const below = p.bullish !== false;
    const y = yAt(below ? bars[p.index].low : bars[p.index].high);
    if (x == null || y == null) continue;
    tags.push({ key: `cp-${p.index}`, x, y: below ? y + 10 : y - 10, text: p.short, bullish: p.bullish, below });
  }
  // Batch 5: trendline break "B" tags (bullish below the bar, bearish above).
  for (const b of data.trendBreaks) {
    const x = xAt(b.index);
    const y = yAt(b.bullish ? bars[b.index].low : bars[b.index].high);
    if (x == null || y == null) continue;
    tags.push({ key: `tlb-${b.index}-${b.bullish}`, x, y: b.bullish ? y + 10 : y - 10, text: "B", bullish: b.bullish, below: b.bullish });
  }
  const trends: LuxTrendline[] = [];
  for (const l of data.trendlines) {
    const x1 = xAt(l.from.index);
    const x2 = xAt(l.to.index);
    const y1 = yAt(l.from.price);
    const y2 = yAt(l.to.price);
    if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
    trends.push({ key: `tl-${l.kind}-${l.from.index}`, x1, y1, x2, y2, upper: l.kind === "upper", active: l.active });
  }
  const charts: LuxChartPattern[] = [];
  for (const p of data.chartPatterns) {
    const P = (q: { index: number; price: number }) => {
      const x = xAt(q.index);
      const y = yAt(q.price);
      return x == null || y == null ? null : { x, y };
    };
    const seg = (l: { from: { index: number; price: number }; to: { index: number; price: number } } | null): LuxSeg | null => {
      const a = l && P(l.from);
      const b = l && P(l.to);
      return a && b ? { x1: a.x, y1: a.y, x2: b.x, y2: b.y } : null;
    };
    const poly = p.points.map(P).filter((c): c is { x: number; y: number } => c != null);
    const upper = seg(p.upper);
    const lower = seg(p.lower);
    const fill = upper && lower ? `${upper.x1},${upper.y1} ${upper.x2},${upper.y2} ${lower.x2},${lower.y2} ${lower.x1},${lower.y1}` : null;
    const breakout = p.breakout ? P(p.breakout) : null;
    // Target box: from the breakout (or pattern end) forward ~1/3 of the pattern, to the target price (min 36 px wide).
    const span = Math.max(6, Math.round((p.end - p.start) / 3));
    const t0 = P(p.target.from);
    const t1 = P({ index: p.target.from.index + span, price: p.target.price });
    const target = t0 && t1 ? { x: t0.x, y: Math.min(t0.y, t1.y), w: Math.max(36, t1.x - t0.x), h: Math.max(1, Math.abs(t1.y - t0.y)), ty: t1.y } : null;
    const prices = [...p.points, p.upper?.from, p.upper?.to, p.lower?.from, p.lower?.to].filter((q): q is { index: number; price: number } => q != null).map((q) => q.price);
    const mid = Math.round((p.start + (p.breakout ? p.breakout.index : p.end)) / 2);
    const lab = P({ index: mid, price: p.bullish ? Math.min(...prices) : Math.max(...prices) });
    if (!lab) continue;
    charts.push({
      key: `chp-${p.kind}-${p.start}-${p.end}`,
      bullish: p.bullish,
      label: p.label,
      poly,
      upper,
      lower,
      fill,
      neck: seg(p.neckline),
      pole: seg(p.pole),
      breakout,
      target,
      labelX: lab.x,
      labelY: lab.y + (p.bullish ? 12 : -12),
    });
  }
  return { levels, sweeps, boxes, vwap, divs, tags, charts, trends };
}

const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";
const PILL_H = 13;
const pillW = (label: string) => label.length * 5.8 + 10;

type PillSpec = { key: string; x: number; y: number; label: string; color: string; anchor: "end" | "start" | "middle"; priority: number; fixed?: boolean; solid?: boolean };

const pillLeft = (x: number, w: number, anchor: "end" | "start" | "middle") => (anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x);

function Pill({ x, y, label, color, bg, anchor = "end", solid = false }: { x: number; y: number; label: string; color: string; bg: string; anchor?: "end" | "start" | "middle"; solid?: boolean }) {
  const w = pillW(label);
  const left = pillLeft(x, w, anchor);
  return (
    <g>
      <rect x={left} y={y - 6.5} width={w} height={PILL_H} rx={2.5} fill={solid ? color : bg} stroke={color} strokeWidth={1} />
      <text x={left + w / 2} y={y + 3.2} textAnchor="middle" fontFamily={FONT} fontSize="9.5" fontWeight="700" fill={solid ? bg : color}>
        {label}
      </text>
    </g>
  );
}

/**
 * Collision avoidance (shared `layoutLabels`, same rules as Trading OS): an
 * overlapping pill stacks one row up / down or hides. Right-rail level pills
 * win over session / killzone names; sweep "$" marks are fixed obstacles.
 */
function placePills(pills: PillSpec[], fixed: Array<{ x: number; y: number; w: number; h: number }>, height: number): PillSpec[] {
  if (pills.length < 2) return pills;
  const boxes = [
    ...fixed.map((b) => ({ ...b, priority: 100, fixed: true })),
    ...pills.map((p) => {
      const w = pillW(p.label);
      return { x: pillLeft(p.x, w, p.anchor), y: p.y - PILL_H / 2, w, h: PILL_H, priority: p.fixed ? 100 + p.priority : p.priority, fixed: p.fixed };
    }),
  ];
  const placed = layoutLabels(boxes, { top: 0, bottom: height });
  const out: PillSpec[] = [];
  pills.forEach((p, i) => {
    const r = placed[fixed.length + i];
    if (!r.hidden) out.push(r.moved ? { ...p, y: r.y + PILL_H / 2 } : p);
  });
  return out;
}

export function LuxLevelsOverlay({ geom, plotRight, plotBottom, colors }: { geom: LuxGeometry; plotRight: number; plotBottom?: number; colors: LuxColors }) {
  if (geom.levels.length === 0 && geom.sweeps.length === 0 && geom.boxes.length === 0 && !geom.vwap && geom.divs.length === 0 && geom.tags.length === 0 && geom.charts.length === 0 && geom.trends.length === 0) return null;
  const pillX = plotRight - 4;
  const v = geom.vwap;
  const pills: PillSpec[] = [];
  for (const b of geom.boxes) {
    if (!b.label) continue;
    pills.push({ key: `p-${b.key}`, x: b.x0, y: b.killzone ? b.yBot + 9 : b.yTop - 9, label: b.label, color: `rgba(${b.rgb},0.9)`, anchor: "start", priority: b.macro ? 0 : b.killzone ? 1 : 2 });
  }
  if (v && v.lastY != null) pills.push({ key: "p-vwap", x: pillX, y: v.lastY, label: "VWAP", color: colors.vwap, anchor: "end", priority: 5 });
  for (const l of geom.levels) if (l.label) pills.push({ key: `p-${l.key}`, x: pillX, y: l.y, label: l.label, color: l.color, anchor: "end", priority: 4 });
  for (const d of geom.divs) {
    pills.push({ key: `p-${d.key}`, x: d.x2, y: d.bullish ? d.y2 + 12 : d.y2 - 12, label: d.label, color: d.bullish ? colors.bull : colors.bear, anchor: "middle", priority: 3, fixed: true, solid: true });
  }
  for (const t of geom.tags) {
    pills.push({ key: `p-${t.key}`, x: t.x, y: t.y, label: t.text, color: t.bullish == null ? colors.eq : t.bullish ? colors.bull : colors.bear, anchor: "middle", priority: 2, fixed: true, solid: true });
  }
  for (const c of geom.charts) {
    pills.push({ key: `p-${c.key}`, x: c.labelX, y: c.labelY, label: c.label, color: c.bullish ? colors.bull : colors.bear, anchor: "middle", priority: 3, fixed: true, solid: true });
  }
  const sweepMarks = geom.sweeps.map((s) => ({ x: s.x1 - 5.5, y: (s.bullish ? s.wickY + 12 : s.wickY - 12) - 6.5, w: 11, h: PILL_H }));
  const shown = placePills(pills, sweepMarks, plotBottom ?? Infinity);
  return (
    <g>
      <defs>
        {geom.levels.map((l) =>
          l.zoneFill ? (
            <linearGradient key={`g-${l.key}`} id={`lux-g-${l.key}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor={l.zoneFill} stopOpacity={0.15} />
              <stop offset="1" stopColor={l.zoneFill} stopOpacity={1} />
            </linearGradient>
          ) : null,
        )}
      </defs>
      {geom.boxes.map((b) => {
        const color = `rgba(${b.rgb},0.9)`;
        const w = Math.max(1, b.x1 - b.x0);
        const h = Math.max(1, b.yBot - b.yTop);
        return (
          <g key={b.key}>
            <rect x={b.x0} y={b.yTop} width={w} height={h} fill={`rgba(${b.rgb},${b.macro ? 0.16 : b.killzone ? 0.13 : 0.06})`} />
            <line x1={b.x0} x2={b.x0 + w} y1={b.yTop} y2={b.yTop} stroke={color} strokeWidth={1} strokeDasharray="3 3" />
            <line x1={b.x0} x2={b.x0 + w} y1={b.yBot} y2={b.yBot} stroke={color} strokeWidth={1} strokeDasharray="3 3" />
          </g>
        );
      })}
      {v ? (
        <g>
          <path d={v.fill2} fill={colors.vwap} fillOpacity={0.05} />
          <path d={v.fill1} fill={colors.vwap} fillOpacity={0.09} />
          <path d={v.u2} fill="none" stroke={colors.vwap} strokeOpacity={0.4} strokeWidth={1} strokeDasharray="1 3" />
          <path d={v.d2} fill="none" stroke={colors.vwap} strokeOpacity={0.4} strokeWidth={1} strokeDasharray="1 3" />
          <path d={v.u1} fill="none" stroke={colors.vwap} strokeOpacity={0.6} strokeWidth={1} strokeDasharray="4 4" />
          <path d={v.d1} fill="none" stroke={colors.vwap} strokeOpacity={0.6} strokeWidth={1} strokeDasharray="4 4" />
          <path d={v.line} fill="none" stroke={colors.vwap} strokeWidth={1.5} />
        </g>
      ) : null}
      {geom.levels.map((l) => {
        const x0 = Math.max(0, Math.min(l.x0, plotRight));
        return (
          <g key={l.key}>
            {l.zoneY != null ? (
              <rect x={x0} y={Math.min(l.y, l.zoneY)} width={Math.max(0, plotRight - x0)} height={Math.abs(l.zoneY - l.y)} fill={`url(#lux-g-${l.key})`} />
            ) : null}
            <line x1={x0} x2={plotRight} y1={l.y} y2={l.y} stroke={l.color} strokeWidth={1} strokeDasharray={l.dashed ? "4 3" : undefined} />
          </g>
        );
      })}
      {geom.sweeps.map((s) => {
        const color = s.bullish ? colors.bull : colors.bear;
        const markY = s.bullish ? s.wickY + 12 : s.wickY - 12;
        return (
          <g key={s.key}>
            <line x1={s.x0} x2={s.x1} y1={s.y} y2={s.y} stroke={color} strokeWidth={1} strokeDasharray="2 2" />
            <circle cx={s.x1} cy={s.wickY} r={2.4} fill="none" stroke={color} strokeWidth={1} />
            <rect x={s.x1 - 5.5} y={markY - 6.5} width={11} height={PILL_H} rx={2.5} fill={color} />
            <text x={s.x1} y={markY + 3.2} textAnchor="middle" fontFamily={FONT} fontSize="9.5" fontWeight="700" fill={colors.pillBg}>
              $
            </text>
          </g>
        );
      })}
      {geom.trends.map((t) => {
        // LuxAlgo colours: upper (pivot-high) lines teal, lower lines red — the colour of the break they lead to.
        const color = t.upper ? colors.bull : colors.bear;
        return (
          <g key={t.key}>
            <line x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={color} strokeWidth={t.active ? 1.6 : 1.2} />
            <circle cx={t.x1} cy={t.y1} r={1.8} fill={color} />
          </g>
        );
      })}
      {geom.charts.map((c) => {
        const color = c.bullish ? colors.bull : colors.bear;
        const line = (l: LuxSeg | null, k: string, style: "solid" | "dashed" | "dotted") =>
          l ? (
            <line
              key={k}
              x1={l.x1}
              y1={l.y1}
              x2={l.x2}
              y2={l.y2}
              stroke={color}
              strokeWidth={style === "solid" ? 1.3 : 1}
              strokeDasharray={style === "dashed" ? "4 3" : style === "dotted" ? "1 3" : undefined}
            />
          ) : null;
        return (
          <g key={c.key}>
            {c.fill ? <polygon points={c.fill} fill={color} fillOpacity={0.07} /> : null}
            {c.target ? (
              <g>
                <rect x={c.target.x} y={c.target.y} width={c.target.w} height={c.target.h} fill={color} fillOpacity={0.06} />
                <line x1={c.target.x} x2={c.target.x + c.target.w} y1={c.target.ty} y2={c.target.ty} stroke={color} strokeOpacity={0.7} strokeWidth={1} strokeDasharray="2 3" />
              </g>
            ) : null}
            {c.poly.length >= 2 ? (
              <g>
                <polyline points={c.poly.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke={color} strokeWidth={1.3} />
                {c.poly.map((q, i) => (
                  <circle key={i} cx={q.x} cy={q.y} r={1.8} fill={color} />
                ))}
              </g>
            ) : null}
            {line(c.upper, "u", "solid")}
            {line(c.lower, "l", "solid")}
            {line(c.neck, "n", "dashed")}
            {line(c.pole, "p", "dotted")}
            {c.breakout ? <circle cx={c.breakout.x} cy={c.breakout.y} r={2.6} fill="none" stroke={color} strokeWidth={1.2} /> : null}
          </g>
        );
      })}
      {geom.divs.map((d) => {
        const color = d.bullish ? colors.bull : colors.bear;
        return (
          <g key={d.key}>
            <line x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke={color} strokeWidth={1.4} strokeDasharray={d.hidden ? "4 3" : undefined} />
            <circle cx={d.x1} cy={d.y1} r={2} fill={color} />
            <circle cx={d.x2} cy={d.y2} r={2} fill={color} />
          </g>
        );
      })}
      {shown.map((p) => (
        <Pill key={p.key} x={p.x} y={p.y} label={p.label} color={p.color} bg={colors.pillBg} anchor={p.anchor} solid={p.solid} />
      ))}
    </g>
  );
}
