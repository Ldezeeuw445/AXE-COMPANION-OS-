"use client";

import type { ChartCanvasHandle } from "@/components/chart/ChartCanvas";
import { equalHighsLows, premiumDiscount } from "@/lib/chart/ta/liquidity";
import { liquiditySweeps, midnightOpen, previousPeriodLevels, swingPoints, type LevelBar } from "@/lib/chart/ta/levels";

/**
 * Batch-1 liquidity & range levels in the LuxAlgo look Trading OS uses: a
 * faded zone where there is one, a thin line from the anchor bar to the right
 * edge and a bordered pill on the right rail. The numbers come from the shared
 * `@/lib/chart/ta` modules, which are byte-identical to Trading OS's
 * `packages/trading-core/src/ta` (pinned by `ta/parity/taParity.test.ts`).
 */

export type LuxFlags = {
  sweeps?: boolean;
  equalHL?: boolean;
  premiumDiscount?: boolean;
  pwhl?: boolean;
  pmhl?: boolean;
  midnightOpen?: boolean;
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
  pillBg: string;
};

type LuxLevel = {
  key: string;
  x0: number;
  y: number;
  label: string;
  color: string;
  dashed?: boolean;
  /** Optional zone (y of the far edge) with its fill colour. */
  zoneY?: number;
  zoneFill?: string;
};

type LuxSweep = { key: string; x0: number; x1: number; y: number; wickY: number; bullish: boolean };

export type LuxGeometry = { levels: LuxLevel[]; sweeps: LuxSweep[] };

const EMPTY: LuxGeometry = { levels: [], sweeps: [] };
const fmt = (p: number) => (Math.abs(p) >= 100 ? p.toFixed(2) : p.toFixed(5).replace(/0+$/, "").replace(/\.$/, ""));

export function anyLuxFlag(flags: LuxFlags): boolean {
  return Boolean(flags.sweeps || flags.equalHL || flags.premiumDiscount || flags.pwhl || flags.pmhl || flags.midnightOpen);
}

/** `candles[i].time` is in seconds (chart time). */
export function buildLuxGeometry(
  candles: ReadonlyArray<{ time: number; open: number; high: number; low: number; close: number }>,
  handle: ChartCanvasHandle,
  flags: LuxFlags,
  colors: LuxColors,
): LuxGeometry {
  if (!anyLuxFlag(flags) || candles.length < 3) return EMPTY;
  const bars: LevelBar[] = candles.map((c) => ({ timestamp: c.time * 1000, open: c.open, high: c.high, low: c.low, close: c.close }));
  const xAt = (i: number) => handle.timeToCoordinate(candles[Math.max(0, Math.min(candles.length - 1, i))].time);
  const yAt = (p: number) => handle.priceToCoordinate(p);
  const levels: LuxLevel[] = [];
  const sweeps: LuxSweep[] = [];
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

  if (flags.pmhl) {
    const m = previousPeriodLevels(bars, "month");
    if (m) {
      push("pmh", 0, m.high, `P${m.label}H`, colors.month);
      push("pml", 0, m.low, `P${m.label}L`, colors.month);
    }
  }
  if (flags.pwhl) {
    const w = previousPeriodLevels(bars, "week");
    if (w) {
      push("pwh", 0, w.high, `P${w.label}H`, colors.week);
      push("pwl", 0, w.low, `P${w.label}L`, colors.week);
    }
  }
  if (flags.premiumDiscount) {
    const r = premiumDiscount(bars);
    if (r) {
      const span = r.high - r.low;
      const x0 = Math.min(r.highIndex, r.lowIndex);
      zone("premium", x0, r.high - span * 0.05, r.high, "Premium", colors.bear, colors.bearFill);
      push("eq", x0, r.equilibrium, `EQ ${fmt(r.equilibrium)}`, colors.eq, { dashed: true });
      zone("ote", x0, Math.min(r.ote.from, r.ote.to), Math.max(r.ote.from, r.ote.to), "OTE", colors.ote, colors.oteFill, true);
      zone("discount", x0, r.low + span * 0.05, r.low, "Discount", colors.bull, colors.bullFill);
    }
  }
  if (flags.equalHL) {
    for (const lvl of equalHighsLows(bars)) {
      if (lvl.sweptAt != null) continue;
      push(`${lvl.kind}-${lvl.touches[0]}`, lvl.touches[0], lvl.price, `${lvl.kind} ×${lvl.touches.length}`, lvl.kind === "EQH" ? colors.bear : colors.bull, { dashed: true });
    }
  }
  if (flags.midnightOpen) {
    const mo = midnightOpen(bars);
    if (mo) push("midnight", mo.index, mo.price, `NY 00:00 ${fmt(mo.price)}`, colors.open, { dashed: true });
  }
  if (flags.sweeps) {
    for (const s of liquiditySweeps(bars, swingPoints(bars, 3))) {
      const x0 = xAt(s.swingIndex);
      const x1 = xAt(s.index);
      const y = yAt(s.swingPrice);
      const wickY = yAt(s.price);
      if (x0 == null || x1 == null || y == null || wickY == null) continue;
      sweeps.push({ key: `sw-${s.index}-${s.swingIndex}`, x0, x1, y, wickY, bullish: s.bullish });
    }
  }
  return { levels, sweeps };
}

const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

function Pill({ x, y, label, color, bg, anchor = "end" }: { x: number; y: number; label: string; color: string; bg: string; anchor?: "end" | "middle" }) {
  const w = label.length * 5.8 + 10;
  const left = anchor === "end" ? x - w : x - w / 2;
  return (
    <g>
      <rect x={left} y={y - 6.5} width={w} height={13} rx={2.5} fill={bg} stroke={color} strokeWidth={1} />
      <text x={left + w / 2} y={y + 3.2} textAnchor="middle" fontFamily={FONT} fontSize="9.5" fontWeight="700" fill={color}>
        {label}
      </text>
    </g>
  );
}

export function LuxLevelsOverlay({ geom, plotRight, colors }: { geom: LuxGeometry; plotRight: number; colors: LuxColors }) {
  if (geom.levels.length === 0 && geom.sweeps.length === 0) return null;
  const pillX = plotRight - 4;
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
      {geom.levels.map((l) => {
        const x0 = Math.max(0, Math.min(l.x0, plotRight));
        return (
          <g key={l.key}>
            {l.zoneY != null ? (
              <rect x={x0} y={Math.min(l.y, l.zoneY)} width={Math.max(0, plotRight - x0)} height={Math.abs(l.zoneY - l.y)} fill={`url(#lux-g-${l.key})`} />
            ) : null}
            <line x1={x0} x2={plotRight} y1={l.y} y2={l.y} stroke={l.color} strokeWidth={1} strokeDasharray={l.dashed ? "4 3" : undefined} />
            <Pill x={pillX} y={l.y} label={l.label} color={l.color} bg={colors.pillBg} />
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
            <rect x={s.x1 - 5.5} y={markY - 6.5} width={11} height={13} rx={2.5} fill={color} />
            <text x={s.x1} y={markY + 3.2} textAnchor="middle" fontFamily={FONT} fontSize="9.5" fontWeight="700" fill={colors.pillBg}>
              $
            </text>
          </g>
        );
      })}
    </g>
  );
}
