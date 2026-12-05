"use client";

/**
 * RSI / MACD divergence lines on AXE Companion's indicator panes (batch 3).
 *
 * Sits over a pane drawn by `IndicatorPane` and maps values exactly the way it
 * does (same padding and scale), so the lines touch the pane's own RSI / MACD
 * curve. Divergences and oscillators come from the shared `ta/patterns`
 * module (byte-identical in Trading OS); Trading OS's
 * `src/components/kline/companion/DivergencePaneOverlay.tsx` is this same
 * component with that app's imports.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { divergences, ema as taEma, macdLine as taMacdLine, rsi as taRsi, type Divergence } from '@/lib/chart/ta/patterns';
import type { MetaApiCandle } from '@/lib/mt5/metaApiClient';
import type { ChartCanvasHandle } from '@/components/chart/ChartCanvas';
import { useChartCanvasHandle } from '@/components/chart/useChartCanvasHandle';

const MIN_AXIS_WIDTH = 56;
const FONT = 'ui-monospace, SFMono-Regular, Menlo, monospace';

export type DivergencePaneColors = { bull: string; bear: string; pillBg: string };

function toTime(raw: string): number | null {
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

export function DivergencePaneOverlay({
  mode,
  candles,
  canvasRef,
  colors,
}: {
  mode: 'rsi' | 'macd';
  candles: MetaApiCandle[];
  canvasRef: React.RefObject<ChartCanvasHandle | null>;
  colors: DivergencePaneColors;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handle = useChartCanvasHandle(canvasRef);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [version, setVersion] = useState(0);
  const [axisWidth, setAxisWidth] = useState(MIN_AXIS_WIDTH);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!handle) return;
    const refresh = () => {
      const w = handle.getRightAxisWidth();
      setAxisWidth(w > 0 ? Math.max(MIN_AXIS_WIDTH, w) : MIN_AXIS_WIDTH);
      setVersion((v) => v + 1);
    };
    refresh();
    return handle.subscribeViewport(refresh);
  }, [handle]);

  // Maths once per candle set.
  const data = useMemo(() => {
    const bars: Array<{ time: number; open: number; high: number; low: number; close: number }> = [];
    for (const c of candles) {
      const time = toTime(c.time);
      const bar = { time: time ?? 0, open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close) };
      if (time == null || ![bar.open, bar.close, bar.high, bar.low].every(Number.isFinite)) continue;
      bars.push(bar);
    }
    const closes = bars.map((b) => b.close);
    const osc = mode === 'rsi' ? taRsi(closes, 14) : taMacdLine(closes);
    let maxAbs = 1e-8;
    if (mode === 'macd') {
      const signal = taEma(osc, 9);
      osc.forEach((m, i) => {
        const s = signal[i];
        for (const v of [m, s, m != null && s != null ? m - s : null]) if (v != null) maxAbs = Math.max(maxAbs, Math.abs(v));
      });
    }
    return { bars, divs: divergences(bars, osc), maxAbs };
  }, [candles, mode]);

  const lines = useMemo(() => {
    void version;
    if (!handle || size.h <= 0) return [];
    const top = 18;
    const bottom = mode === 'rsi' ? 6 : 8;
    const usable = Math.max(20, size.h - top - bottom);
    const y = (v: number) => (mode === 'rsi' ? top + (1 - v / 100) * usable : top + usable / 2 - (v / data.maxAbs) * (usable / 2));
    const out: Array<{ d: Divergence; x1: number; y1: number; x2: number; y2: number }> = [];
    for (const d of data.divs) {
      const x1 = handle.timeToCoordinate(data.bars[d.from.index].time);
      const x2 = handle.timeToCoordinate(data.bars[d.to.index].time);
      if (x1 == null || x2 == null) continue;
      out.push({ d, x1, y1: y(d.from.value), x2, y2: y(d.to.value) });
    }
    return out;
  }, [data, handle, mode, size.h, version]);

  const plotRight = Math.max(0, size.w - axisWidth);
  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-0 z-[5]" aria-hidden>
      <svg width={size.w} height={size.h} className="absolute inset-0">
        <defs>
          <clipPath id={`div-pane-clip-${mode}`}>
            <rect x={0} y={0} width={plotRight} height={size.h} />
          </clipPath>
        </defs>
        <g clipPath={`url(#div-pane-clip-${mode})`}>
          {lines.map(({ d, x1, y1, x2, y2 }) => {
            const color = d.bullish ? colors.bull : colors.bear;
            const label = `${d.kind === 'hidden' ? 'H ' : ''}${d.bullish ? 'Bull' : 'Bear'}`;
            const w = label.length * 5.4 + 8;
            const ty = d.bullish ? y2 + 10 : y2 - 10;
            return (
              <g key={`${d.from.index}-${d.to.index}-${d.bullish}`}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.4} strokeDasharray={d.kind === 'hidden' ? '4 3' : undefined} />
                <circle cx={x1} cy={y1} r={2} fill={color} />
                <circle cx={x2} cy={y2} r={2} fill={color} />
                <rect x={x2 - w / 2} y={ty - 6} width={w} height={12} rx={2.5} fill={color} />
                <text x={x2} y={ty + 3} textAnchor="middle" fontFamily={FONT} fontSize="8.5" fontWeight="700" fill={colors.pillBg}>
                  {label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
