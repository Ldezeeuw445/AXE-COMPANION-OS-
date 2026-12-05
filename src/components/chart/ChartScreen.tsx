"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpDown,
  BarChart2,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Crosshair,
  GitBranch,
  Landmark,
  Layers,
  LineChart,
  MessageSquare,
  Maximize2,
  Minimize2,
  MoveHorizontal,
  Minus,
  Save,
  Sparkles,
  Sun,
  Droplets,
  Clock,
  Timer,
  Columns2,
  CandlestickChart,
  Shapes,
  TrendingDown,
  Zap,
  AlarmClock,
  Trash2,
  Spline,
  Square,
  TrendingUp,
  Type,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { TosNotice, type TosNoticeAccent } from "@/components/ui/TosNotice";
import { LiveStatusReporter } from "@/components/shell/LiveStatusReporter";
import { isPhoneLandscapeViewport, isTabletChartLayout, lockTabletLandscape } from "@/lib/viewport/tablet";
import { accountTypeFromBroker } from "@/lib/session/accountType";
import { patchActiveSession, useActiveSession } from "@/lib/session/activeSessionStore";
import { useShellViewport } from "@/lib/viewport/shellViewport";
import { useTabletNavCollapse } from "@/components/shell/TabletNavCollapse";
import { ChartLandscapeDrawer, ChartLandscapeDockHandle } from "@/components/chart/ChartLandscapeDrawer";
import { ChartQuickActions } from "@/components/chart/ChartQuickActions";
import { ChartWorkflowFavorites } from "@/components/chart/ChartWorkflowFavorites";
import { ChartDismissibleNotice, useChartDismissedNotices } from "@/components/chart/ChartDismissibleNotice";
import { SquawkBar } from "@/components/market/SquawkBar";
import { ChartBottomDock } from "@/components/chart/ChartBottomDock";
import { ChartQuoteStrip } from "@/components/chart/ChartQuoteStrip";
import { ChartPnlBar } from "@/components/chart/ChartPnlBar";
import { prijsOpAfstand } from "@/lib/chart/positieTotaal";
import { dagVeranderingPct, dagVeranderingTekst } from "@/lib/chart/dayChange";
import { useAppTopBar } from "@/components/shell/AppTopBarContext";
import { CHART_TF_OPTIONS } from "@/lib/broker/chartTimeframes";
import {
  formatBrokerPrice,
  priceDigitsForSymbol,
} from "@/lib/broker/symbolFormat";
import type { ChartOverlayRow, ChartPageData, PendingOrderOverlay } from "@/lib/broker/loadChartPageData";
import { AxeChartActionBus } from "@/lib/axeChartActions/chartActionBus";
import {
  buildFibonacciActionFromCandles,
  buildTrendlinePairFromCandles,
} from "@/lib/axeChartActions/swingAnalysis";
import type {
  ChartActionCommand,
  ChartActionResult,
} from "@/lib/axeChartActions/chartActionTypes";
import { ChartCanvas, type ChartCanvasHandle } from "@/components/chart/ChartCanvas";
import { useQuickJournal } from "@/components/journal/QuickJournalHost";
import {
  captureElementFrame,
  registerChartFrameCapture,
} from "@/lib/journal/chartCaptureRegistry";
import { ChartThemeTogglerButton, CHART_THEME_VIEW_TRANSITION } from "@/components/chart/ChartThemeTogglerButton";
import { ChartPendingOrderSheet } from "@/components/chart/ChartPendingOrderSheet";
import { TradePlanLine } from "@/components/chart/TradePlanLine";
import {
  PositionLabelsOverlay,
  type SlTpDraft,
  slTpDraftKeyForOrder,
  slTpDraftKeyForPosition,
} from "@/components/chart/PositionLabelsOverlay";
import {
  useLiveChart,
  type LivePosition,
  type LivePendingOrder,
  type LiveTransport,
  type LiveUiStatus,
} from "@/components/chart/useLiveChart";
import { usePageVisible } from "@/components/chart/usePageVisible";
import {
  getChartTheme,
  readChartThemeKey,
  readGridStyle,
  type ChartThemeKey,
  type ChartGridStyle,
} from "@/components/chart/chartTheme";
import {
  pullChartPrefs,
  pushChartPrefs,
  seedGlobalsFromAccount,
  seedGlobalsFromSymbol,
  writePref,
  writeSymbolPref,
} from "@/lib/accountPreferences";
import { describeResolvedLayers, resolveIndicatorNames } from "@/lib/axeChartActions/indicatorMapping";
import { consumeLocalChartActions } from "@/lib/axeChartActions/chartActionQueue";
import {
  AxeContextToolbar,
  type AxeToolbarSection,
} from "@/components/axe/AxeContextToolbar";
import {
  appendAnnotation,
  hydrateAnnotations,
  loadAnnotations,
  removeAnnotation,
  saveAnnotations,
} from "@/components/chart/annotations/store";
import type {
  AnnotationPoint,
  ChartAnnotation,
} from "@/components/chart/annotations/types";
import { FibAnnotationLayer } from "@/components/chart/annotations/FibAnnotationLayer";
import { TrendlineAnnotationLayer } from "@/components/chart/annotations/TrendlineAnnotationLayer";
import { RectangleAnnotationLayer } from "@/components/chart/annotations/RectangleAnnotationLayer";
import { TextAnnotationLayer } from "@/components/chart/annotations/TextAnnotationLayer";
import { HorizontalLevelAnnotationLayer } from "@/components/chart/annotations/HorizontalLevelAnnotationLayer";
import { ChartIndicatorLayer } from "@/components/chart/indicators/ChartIndicatorLayer";
import { IndicatorPane } from "@/components/chart/indicators/IndicatorPane";
import { DivergencePaneOverlay } from "@/components/chart/indicators/DivergencePaneOverlay";

/** Batch 3: divergence lines on the RSI / MACD panes (same colours as the price-chart lines). */
const DIVERGENCE_PANE_COLORS = { bull: "rgba(8,153,129,0.95)", bear: "rgba(242,54,69,0.95)", pillBg: "rgba(10,12,16,0.92)" };
import { PANE_MODES, normalizePaneOrder, paneHeightKey, type PaneMode } from "@/lib/chart/panes";
import { stackLayout } from "@/lib/chart/stackedTimeframes";
import { ChartBiasPane } from "./ChartBiasPane";
import { FutureProjectionCursor } from "@/components/chart/FutureProjectionCursor";
import { ChartOrderBookDrawer } from "@/components/chart/ChartOrderBookDrawer";
import { ChartNewsDrawer } from "@/components/chart/ChartNewsDrawer";
import {
  ChartOrderConfirm,
  type OrderConfirmInput,
  type OrderConfirmStatus,
} from "@/components/chart/ChartOrderConfirm";
import { computeLivePnl, useDemoPositions } from "@/components/chart/useDemoPositions";
import { AccountRiskBand } from "@/components/risk/AccountRiskBand";
import { useDemoPendingOrders } from "@/components/chart/useDemoPendingOrders";
import { useDemoLivePrice } from "@/components/chart/useDemoLivePrice";
import { chartPreferenceEvent } from "@/lib/adaptive/eventTypes";
import { trackAdaptiveEvent } from "@/lib/adaptive/trackAdaptiveEvent";
import { useInstantSlTpModify } from "@/lib/chart/instantSlTpModify";
import { useLiveTradingFlag } from "@/lib/liveTrading/liveTradingFlag";
import { useAmbient } from "@/components/ambient/AmbientProvider";
import { useAlertEvaluator, type AlertFiredEvent } from "@/lib/alerts/useAlertEvaluator";
import type { WorkflowRuntime } from "@/lib/workflows/status";
import { writeCachedChart, prefetchTimeframes } from "@/lib/chart/clientChartCache";
import { setActiveAccountAction } from "@/app/actions/brokerAccounts";

const TICK_REACT_THROTTLE_MS = 150;
const SNAPSHOT_INTERVAL_MS = 60_000;
const ROUTE_PENDING_VISUAL_BUDGET_MS = 12_000;

const CHART_SCALE_MODES = [
  { id: "near", label: "Close view" },
  { id: "mid", label: "Mid view" },
  { id: "far", label: "Wide view" },
] as const;

type Props = {
  data: ChartPageData;
  initialAction?: string;
  /** Server-loaded live-trading enabled flag (from user_workspace_preferences). */
  liveTradingEnabled?: boolean;
  /** Server-loaded instant SL/TP on drag release preference. */
  instantSlTpModify?: boolean;
  favoriteWorkflowIds?: string[];
  workflowRuntime?: WorkflowRuntime;
  /** Pro+ unlocks MACD, Bollinger, VWAP, POC and SMC overlay suite. */
  canFullIndicators?: boolean;
};

type DrawingMode = "fib_retracement" | "trendline" | "rectangle" | "text" | "horizontal_level" | null;

const DRAWING_POINT_COUNT: Record<Exclude<DrawingMode, null>, number> = {
  fib_retracement: 2,
  trendline: 2,
  rectangle: 2,
  text: 1,
  horizontal_level: 1,
};

function drawingStartHint(mode: Exclude<DrawingMode, null>): string {
  switch (mode) {
    case "fib_retracement":
      return "Tap the swing high, then the swing low";
    case "trendline":
      return "Tap the first anchor, then the second";
    case "rectangle":
      return "Tap one corner, then the opposite corner";
    case "text":
      return "Tap where the label should sit";
    case "horizontal_level":
      return "Tap the price level for the horizontal line";
  }
}

function drawingNextHint(mode: Exclude<DrawingMode, null>): string {
  switch (mode) {
    case "fib_retracement":
      return "Now tap the swing low to complete Fibonacci";
    case "trendline":
      return "Now tap the second anchor to complete the trendline";
    case "rectangle":
      return "Now tap the opposite corner to complete the rectangle";
    case "text":
    case "horizontal_level":
      return "";
  }
}
type OrderTicketType = "market" | "buy_limit" | "sell_limit" | "buy_stop" | "sell_stop";
type PendingOrderTicketType = Exclude<OrderTicketType, "market">;

function chatQ(text: string): string {
  return `/chat?q=${encodeURIComponent(text)}`;
}

function buildHref(account: string | null, symbol: string, tf: string): string {
  const params = new URLSearchParams();
  if (account) params.set("account", account);
  params.set("symbol", symbol);
  params.set("tf", tf);
  return `/chart?${params.toString()}`;
}

function sessionCopy(now = new Date()): string {
  const utcHour = now.getUTCHours() + now.getUTCMinutes() / 60;
  const sessions: string[] = [];
  if (utcHour >= 0 && utcHour < 8) sessions.push("Asia");
  if (utcHour >= 7 && utcHour < 16) sessions.push("London");
  if (utcHour >= 12 && utcHour < 21) sessions.push("NY");
  return sessions.length ? sessions.join(" + ") : "After-hours";
}

function marketSessionState(symbol: string, now = new Date()): { state: "open" | "after_hours" | "closed"; label: string; reason: string } {
  const s = symbol.toUpperCase();
  if (s.startsWith("BTC") || s.startsWith("ETH")) {
    return { state: "open", label: "Open", reason: "Crypto trades continuously." };
  }
  const day = now.getUTCDay();
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  const weekendClosed = day === 6 || (day === 5 && hour >= 22) || (day === 0 && hour < 22);
  if (weekendClosed) {
    return {
      state: "closed",
      label: "Closed",
      reason: "Broker session is closed; AXE freezes the last stable broker price until a fresh tick arrives.",
    };
  }
  if (["XAU", "XAG", "EUR", "GBP", "USD", "NAS", "US100", "SPX", "US500", "US30", "DOW"].some((prefix) => s.startsWith(prefix))) {
    return { state: "open", label: "Open", reason: "Broker session is open." };
  }
  return { state: "after_hours", label: "After-hours", reason: "No confirmed live market session for this symbol." };
}

function eventFreshEnough(iso: string | null | undefined, maxAgeMs = 30_000): boolean {
  if (!iso) return false;
  const time = Date.parse(iso);
  return Number.isFinite(time) && Math.abs(Date.now() - time) <= maxAgeMs;
}

function newAnnotationId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function statusPillCopy(
  live: LiveUiStatus,
  transport: LiveTransport,
  providerStatus: string | null,
  hasCandles: boolean,
  hasFreshLiveData: boolean,
  sessionState: ReturnType<typeof marketSessionState>,
): { label: string; className: string; dot: string } {
  if (sessionState.state !== "open" && hasCandles && !hasFreshLiveData) {
    return {
      label: sessionState.label,
      className: "border-white/12 bg-white/[0.04] text-tos-muted",
      dot: "bg-white/30",
    };
  }
  if (providerStatus === "failed") {
    return {
      label: "Connection issue",
      className: "border-rose-500/30 bg-rose-500/12 text-rose-200/95",
      dot: "bg-rose-400/85",
    };
  }
  if (providerStatus === "provider_not_configured") {
    return {
      label: "Not configured",
      className: "border-amber-500/30 bg-amber-500/12 text-amber-200/95",
      dot: "bg-amber-300/85",
    };
  }
  if (providerStatus === "demo") {
    return {
      label: "Demo",
      className: "border-white/[0.10] bg-white/[0.05] text-white/90",
      dot: "bg-white/60",
    };
  }
  if ((live === "connected" || live === "live_stream") && hasFreshLiveData) {
    const transportTag =
      transport === "ws" ? " · WS" : transport === "sse" ? " · SSE" : "";
    return {
      label: `AXE Live${transportTag}`,
      className: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200/95 shadow-[0_0_22px_-16px_rgba(52,211,153,0.9)]",
      dot: "bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.75)]",
    };
  }
  if (live === "connected" || live === "live_stream") {
    return {
      label: hasCandles ? "Warming" : "Loading",
      className: "border-white/[0.08] bg-white/[0.04] text-white/90",
      dot: "bg-white/60",
    };
  }
  if (live === "stale") {
    return {
      label: "Data stale",
      className: "border-amber-400/30 bg-amber-400/10 text-amber-200/95",
      dot: "bg-amber-300/85",
    };
  }
  if (live === "delayed_polling") {
    if (hasFreshLiveData) {
      return {
        label: "AXE Live",
        className: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200/95 shadow-[0_0_22px_-16px_rgba(52,211,153,0.9)]",
        dot: "bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.75)]",
      };
    }
    return {
      label: "Delayed",
      className: "border-amber-400/30 bg-amber-400/10 text-amber-200/95",
      dot: "bg-amber-300/85",
    };
  }
  if (live === "reconnecting") {
    return {
      label: "Recovering",
      className: "border-amber-400/30 bg-amber-400/10 text-amber-200/95",
      dot: "bg-amber-300/85 animate-pulse",
    };
  }
  if (live === "offline") {
    return {
      label: "Cached",
      className: "border-white/12 bg-white/[0.04] text-tos-muted",
      dot: "bg-white/30",
    };
  }
  if (live === "connecting") {
    return {
      label: "Connecting",
      className: "border-white/[0.08] bg-white/[0.04] text-white/80",
      dot: "bg-white/60 animate-pulse",
    };
  }
  if (hasCandles) {
    return {
      label: providerStatus === "stale" ? "Cached" : "Loaded",
      className: "border-white/12 bg-white/[0.04] text-tos-muted",
      dot: "bg-white/30",
    };
  }
  return {
    label: "Idle",
    className: "border-white/12 bg-white/[0.04] text-tos-muted",
    dot: "bg-white/30",
  };
}

/** Compact WS / SSE badge for the chart overlay header (mobile + desktop). */
function chartTransportBadge(
  live: LiveUiStatus,
  transport: LiveTransport,
  providerStatus: string | null,
  liveFresh: boolean,
): { label: string; className: string; title: string } | null {
  if (providerStatus === "demo") {
    return {
      label: "Demo",
      className: "border-white/12 bg-white/[0.05] text-white/70",
      title: "Demo price stream — not a live broker feed",
    };
  }
  if (liveFresh && (live === "connected" || live === "live_stream" || live === "delayed_polling")) {
    if (transport === "ws") {
      return {
        label: "WS",
        className: "border-emerald-400/30 bg-emerald-400/12 text-emerald-200/95",
        title: "AXE Live · WebSocket (primary stream)",
      };
    }
    if (transport === "sse") {
      return {
        label: "SSE",
        className: "border-amber-400/30 bg-amber-400/12 text-amber-200/95",
        title: "AXE Live · SSE fallback stream",
      };
    }
  }
  if (live === "connecting") {
    return {
      label: "…",
      className: "border-white/10 bg-white/[0.04] text-white/60",
      title: "Opening live feed",
    };
  }
  if (live === "reconnecting") {
    return {
      label: "↻",
      className: "border-amber-400/25 bg-amber-400/10 text-amber-200/90",
      title: "Recovering live feed",
    };
  }
  if (live === "offline" || live === "stale") {
    return {
      label: "Cache",
      className: "border-white/12 bg-white/[0.04] text-tos-muted",
      title: "Cached broker candles — live stream unavailable",
    };
  }
  return null;
}

function formatLiveAge(iso: string | null): string | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  return `${minutes}m ago`;
}

function sameOverlayRows(a: ChartOverlayRow[], b: ChartOverlayRow[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (
      left.id !== right.id ||
      left.side !== right.side ||
      left.volume !== right.volume ||
      left.entryPrice !== right.entryPrice ||
      left.stopLoss !== right.stopLoss ||
      left.takeProfit !== right.takeProfit ||
      left.profit !== right.profit ||
      left.currentPrice !== right.currentPrice
    ) {
      return false;
    }
  }
  return true;
}

function failureCardCopy(
  failure: ChartPageData["failure"],
  opts?: { hasDemo?: boolean; hasAlpaca?: boolean },
) {
  switch (failure) {
    case "account_not_connected":
      return {
        title: opts?.hasDemo ? "Select an account to load the chart" : "Connect a broker account",
        body: opts?.hasDemo
          ? "Use AXE Demo Account for instant virtual charts and paper fills, or connect MT5 / Alpaca Paper under Accounts."
          : "Connect MT5 Cloud or enable Alpaca Paper under Accounts to unlock broker charts.",
      };
    case "broker_symbol_not_found":
      return {
        title: "Symbol unsupported by active broker",
        body:
          "AXE could not map this clean symbol to a broker symbol on the active MT5 account. Sync the account, pick a supported symbol, or check Data details.",
      };
    case "candles_unavailable":
      return {
        title: "Broker candles unavailable",
        body:
          "The symbol mapping exists, but this account did not return candles for the selected timeframe. The market may be closed or the account needs Sync.",
      };
    case "timeframe_unavailable":
      return {
        title: "Timeframe not available",
        body: "This broker symbol does not expose this timeframe. Try H1 or D1.",
      };
    case "live_stream_unavailable":
      return {
        title: "Live stream unavailable",
        body: "REST data still works. Live updates will resume when the stream reconnects.",
      };
    case "current_price_unavailable":
      return {
        title: "Current broker price unavailable",
        body: "Candles loaded, but MetaAPI did not return bid/ask for this broker symbol. AXE will not mark the feed live until a real quote arrives.",
      };
    case "metaapi_timeout":
      return {
        title: "MetaAPI market data timed out",
        body: "The broker terminal did not answer the candle/current-price request within AXE's render budget. Retry after Sync or redeploy.",
      };
    case "market_data_unavailable":
      return {
        title: "Broker market data unavailable",
        body: "AXE could not complete the broker market-data request for this symbol/timeframe.",
      };
    case "provider_not_configured":
      return {
        title: "Chart not configured for this deployment",
        body: "AXE MT5 Cloud is not configured on the server. Connect the server token to enable broker data.",
      };
    case "ok":
    default:
      return null;
  }
}

function draggablePlanDistance(candles: ChartPageData["candles"], fallbackPrice: number | null): number {
  const recent = candles.slice(-80);
  const highs = recent.map((c) => c.high).filter(Number.isFinite);
  const lows = recent.map((c) => c.low).filter(Number.isFinite);
  if (highs.length && lows.length) {
    const range = Math.max(...highs) - Math.min(...lows);
    if (Number.isFinite(range) && range > 0) return Math.max(range * 0.18, Math.abs(fallbackPrice ?? 1) * 0.001);
  }
  return Math.max(Math.abs(fallbackPrice ?? 1) * 0.0015, 1);
}

/**
 * MT5-style resizable pane wrapper. Renders a thin grab-handle along the top
 * edge of the pane; dragging it up grows the pane (and shrinks the chart
 * above), dragging it down shrinks it. Pointer capture keeps the drag glued
 * to the finger even when it leaves the handle area.
 */
/* ── Indicator pane ordering ──────────────────────────────────── */
const PANE_MODE_DEFAULT: PaneMode[] = [...PANE_MODES];
const PRO_ONLY_INDICATORS = new Set(["macd", "bollinger", "vwap", "poc", "stoch", "adx"]);

function ResizablePane({
  height,
  onResize,
  minHeight,
  maxHeight,
  children,
  ariaLabel,
  onMoveUp,
  onMoveDown,
}: {
  height: number;
  onResize: (next: number) => void;
  minHeight: number;
  maxHeight: number;
  children: React.ReactNode;
  ariaLabel: string;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const dragRef = useRef<{ startY: number; startH: number } | null>(null);
  const reorderRef = useRef<{ startY: number; moved: boolean } | null>(null);
  const canReorder = Boolean(onMoveUp || onMoveDown);
  const REORDER_THRESHOLD = 40; // px to trigger swap

  return (
    <div className="relative shrink-0" style={{ height }}>
      {/* Separator bar: right side = resize handle, left side = reorder grip */}
      <div className="absolute inset-x-0 -top-1 z-30 flex h-3 items-center" style={{ touchAction: "none" }}>
        {/* Reorder grip — left zone (48px wide, only when multiple panes) */}
        {canReorder && (
          <div
            className="flex h-full w-12 shrink-0 cursor-grab items-center justify-center active:cursor-grabbing"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.setPointerCapture(event.pointerId);
              reorderRef.current = { startY: event.clientY, moved: false };
            }}
            onPointerMove={(event) => {
              const ro = reorderRef.current;
              if (!ro) return;
              const delta = event.clientY - ro.startY;
              if (!ro.moved && Math.abs(delta) >= REORDER_THRESHOLD) {
                ro.moved = true;
                if (delta < 0 && onMoveUp) onMoveUp();
                if (delta > 0 && onMoveDown) onMoveDown();
              }
            }}
            onPointerUp={(event) => {
              reorderRef.current = null;
              try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* noop */ }
            }}
            onPointerCancel={() => { reorderRef.current = null; }}
            aria-label={`Drag to reorder ${ariaLabel}`}
          >
            {/* ≡ grip dots */}
            <div className="flex flex-col gap-[2px]">
              <span className="block h-[1.5px] w-3 rounded-full bg-white/25" />
              <span className="block h-[1.5px] w-3 rounded-full bg-white/25" />
              <span className="block h-[1.5px] w-3 rounded-full bg-white/25" />
            </div>
          </div>
        )}
        {/* Resize handle — the rest of the bar */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={ariaLabel}
          className="flex h-full flex-1 cursor-ns-resize items-center justify-center"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            dragRef.current = { startY: event.clientY, startH: height };
          }}
          onPointerMove={(event) => {
            const drag = dragRef.current;
            if (!drag) return;
            const delta = drag.startY - event.clientY; // up = grow
            const next = Math.min(maxHeight, Math.max(minHeight, drag.startH + delta));
            onResize(next);
          }}
          onPointerUp={(event) => {
            if (!dragRef.current) return;
            dragRef.current = null;
            try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* noop */ }
          }}
          onPointerCancel={() => { dragRef.current = null; }}
        >
          <span className="h-0.5 w-10 rounded-full bg-white/20" aria-hidden />
        </div>
      </div>
      {children}
    </div>
  );
}

export function ChartScreen({
  data,
  initialAction,
  liveTradingEnabled = false,
  instantSlTpModify = false,
  favoriteWorkflowIds = [],
  workflowRuntime,
  canFullIndicators = false,
}: Props) {
  const router = useRouter();
  const { playSound, vibrate } = useAmbient();
  const session = useActiveSession();
  const drawingSymbol = data.symbol || session.symbol;
  const drawingTf = data.timeframeKey || session.timeframe;
  const tfLabel = CHART_TF_OPTIONS.find((t) => t.key === data.timeframeKey)?.label ?? data.timeframeKey.toUpperCase();
  const accountId = data.account?.brokerAccountId ?? null;

  /**
   * Twee charts boven elkaar: de richting boven, het moment onder. Punt 16.
   *
   * Standaard uit. De voorkeur staat onder `axe.chart.stackedBias`; er is nog
   * geen knop voor, omdat de chart-drawer een navigatiemenu is en geen
   * instellingenpaneel — daar hoort dit niet zonder die drawer te
   * herontwerpen, en dat vraagt iemand die het scherm kan zien.
   */
  const [stackedBias, setStackedBias] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(0);

  useEffect(() => {
    try {
      setStackedBias(window.localStorage.getItem("axe.chart.stackedBias") === "1");
    } catch {
      /* private window of geblokkeerde opslag: dan gewoon uit */
    }
    const meet = () => setViewportHeight(window.innerHeight);
    meet();
    window.addEventListener("resize", meet);
    return () => window.removeEventListener("resize", meet);
  }, []);

  // De hoogte die voor de twee charts overblijft, los van werkbalk en
  // koersregel. Onder de drempel beslist stackLayout zelf dat één chart beter
  // is dan twee vegen.
  const biasLayout = stackedBias
    ? stackLayout(data.timeframeKey, Math.max(0, viewportHeight - 260))
    : ({ stacked: false, reason: "te_weinig_hoogte" } as const);
  const trackChartPreference = useCallback(
    (eventType: Parameters<typeof chartPreferenceEvent>[0], payload: Record<string, unknown>) => {
      void trackAdaptiveEvent(
        chartPreferenceEvent(eventType, accountId, {
          symbol: data.symbol,
          timeframe: data.timeframeKey,
          ...payload,
        }),
      );
    },
    [accountId, data.symbol, data.timeframeKey],
  );
  const [, startRouteTransition] = useTransition();
  const [pendingTfKey, setPendingTfKey] = useState<string | null>(null);
  const [routeFallbackMessage, setRouteFallbackMessage] = useState<string | null>(null);

  // Chart-only guard against accidental horizontal page drift on iOS/PWA.
  // Desktop stays untouched.
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const isMobileViewport = window.matchMedia("(max-width: 1024px)").matches;
    const isStandalonePwa =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (!isMobileViewport && !isStandalonePwa) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflowX = html.style.overflowX;
    const prevBodyOverflowX = body.style.overflowX;
    html.style.overflowX = "hidden";
    body.style.overflowX = "hidden";
    return () => {
      html.style.overflowX = prevHtmlOverflowX;
      body.style.overflowX = prevBodyOverflowX;
    };
  }, []);

  const [livePrice, setLivePrice] = useState<number | null>(data.lastPrice);
  const [liveBid, setLiveBid] = useState<number | null>(data.lastBid);
  const [liveAsk, setLiveAsk] = useState<number | null>(data.lastAsk);
  const [lastTickAt, setLastTickAt] = useState<string | null>(data.lastTickAt);
  const [overlays, setOverlays] = useState<ChartOverlayRow[]>(data.positionsOnSymbol);
  const [livePositionsCount, setLivePositionsCount] = useState<number>(data.totalPositions);
  const [pendingOrders, setPendingOrders] = useState<PendingOrderOverlay[]>(data.pendingOrdersOnSymbol);
  const canvasRef = useRef<ChartCanvasHandle>(null);
  const lastReactPriceAt = useRef<number>(0);
  const { openQuickJournal } = useQuickJournal();

  useEffect(() => {
    trackChartPreference("chart_opened", {
      brokerSymbol: data.brokerSymbol,
      connectionMethod: data.account?.connectionMethod ?? null,
    });
  }, [data.account?.connectionMethod, data.brokerSymbol, trackChartPreference]);

  // ── Per-account settings: seed global localStorage from scoped keys ──
  // When accountId changes (account switch), overwrite global keys with
  // that account's stored values so all downstream reads (indicators,
  // theme, pane heights) instantly reflect the account's settings.
  const prevAccountRef = useRef<string | null>(null);
  useEffect(() => {
    if (accountId && accountId !== prevAccountRef.current) {
      seedGlobalsFromAccount(accountId);
      prevAccountRef.current = accountId;
      // Re-read chart theme + grid after seeding (may differ per account)
      setChartThemeKey(readChartThemeKey());
      setChartGridStyle(readGridStyle());
    }
  }, [accountId]);

  /**
   * Adopt the setup saved on the trader's account, once per mount.
   *
   * Runs after the local values are already on screen, so a slow or failed
   * pull leaves the chart exactly as it was rather than flashing defaults.
   * Only scopes newer than this device's are applied — a scope this device
   * has never written is adopted outright, which is the new-phone case and
   * the whole point. `syncedPrefs` bumps so the layers below re-read.
   */
  const [syncedPrefs, setSyncedPrefs] = useState(0);
  useEffect(() => {
    let alive = true;
    void pullChartPrefs().then((adopted) => {
      if (!alive || adopted.length === 0) return;
      setChartThemeKey(readChartThemeKey());
      setChartGridStyle(readGridStyle());
      setSyncedPrefs((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, []);

  /**
   * Write to symbol-scoped + global localStorage for the active pair, then
   * send it up.
   *
   * localStorage first and synchronously, so the chart never waits on a
   * network call to redraw; the push is debounced per scope, because the
   * pane-height drag writes on every change and one request per pixel would
   * be absurd.
   */
  const savePref = useCallback(
    (key: string, value: string) => {
      writeSymbolPref(accountId, data.symbol, key, value);
      pushChartPrefs(accountId, data.symbol);
    },
    [accountId, data.symbol],
  );

  const [chartThemeKey, setChartThemeKey] = useState<ChartThemeKey>(() => readChartThemeKey());
  const [chartGridStyle, setChartGridStyle] = useState<ChartGridStyle>(() => readGridStyle());
  const chartTheme = useMemo(() => getChartTheme(chartThemeKey), [chartThemeKey]);
  const handleChartThemeChange = useCallback((key: ChartThemeKey) => {
    writePref(accountId ?? null, "axe-chart-theme", key);
    setChartThemeKey(key);
    // Theme and grid are per account, not per symbol — the `*` symbol scope.
    pushChartPrefs(accountId ?? null, null);
    fetch("/api/preferences/chart-theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: key }),
      credentials: "include",
    }).catch(() => {});
  }, [accountId]);
  const isVisible = usePageVisible();
  const liveEnabled =
    data.failure === "ok" && data.source === "MetaApi MT5" && Boolean(accountId) && isVisible;
  const isDemoAccount = data.account?.connectionMethod === "demo_paper";
  const sessionState = useMemo(() => marketSessionState(data.symbol), [data.symbol]);
  const closedCanonicalPrice = useMemo(() => data.lastPrice ?? data.candles.at(-1)?.close ?? null, [data.candles, data.lastPrice]);
  const demoTickPrice = useDemoLivePrice(isDemoAccount, data.symbol, closedCanonicalPrice);
  useEffect(() => {
    if (!isDemoAccount || demoTickPrice == null || !Number.isFinite(demoTickPrice)) return;
    setLivePrice(demoTickPrice);
    setLastTickAt(new Date().toISOString());
  }, [isDemoAccount, demoTickPrice]);

  /* ── Landscape fullscreen mode ───────────────────────────────── */
  const [isFullscreen, setIsFullscreen] = useState(false);
  const shellViewport = useShellViewport();
  const [isTabletLayout, setIsTabletLayout] = useState(shellViewport === "tablet");
  const { enabled: tabletNavCollapse, collapse: collapseTabletNav } =
    useTabletNavCollapse();
  const [landscapeDockOpen, setLandscapeDockOpen] = useState(false);
  const chartFrameRef = useRef<HTMLDivElement | null>(null);
  const userDismissedLandscapeRef = useRef(false);

  useEffect(() => {
    registerChartFrameCapture(async () => {
      const root = chartFrameRef.current;
      if (root) {
        const composed = await captureElementFrame(root);
        if (composed) return composed;
      }
      const shot = canvasRef.current?.takeScreenshot();
      if (!shot) return null;
      return await new Promise<Blob | null>((resolve) => {
        shot.toBlob((blob) => resolve(blob), "image/png");
      });
    });
    return () => registerChartFrameCapture(null);
  }, []);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (!next) userDismissedLandscapeRef.current = true;
      if (next) {
        try {
          const s = screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } };
          s.orientation?.lock?.("landscape-primary")?.catch(() => {});
        } catch { /* not supported */ }
      } else {
        try {
          const s = screen as unknown as { orientation?: { unlock?: () => void } };
          s.orientation?.unlock?.();
        } catch { /* not supported */ }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => setIsTabletLayout(isTabletChartLayout());
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);

  useEffect(() => {
    if (!isTabletLayout) return;
    lockTabletLandscape();
  }, [isTabletLayout]);

  // Auto-enter immersive chart on phone landscape; restore portrait layout on exit.
  useEffect(() => {
    if (typeof window === "undefined") return;

    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    function unlockOrientation() {
      try {
        const s = screen as unknown as { orientation?: { unlock?: () => void } };
        s.orientation?.unlock?.();
      } catch {
        /* not supported */
      }
    }

    function resetPortraitViewport() {
      document.body.classList.remove("chart-landscape-active");
      document.body.style.removeProperty("position");
      document.body.style.removeProperty("top");
      document.body.style.removeProperty("width");
      document.body.style.removeProperty("height");
      document.documentElement.style.removeProperty("height");
      window.scrollTo(0, 0);
    }

    function syncLandscape() {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const landscapeQuery = window.matchMedia("(orientation: landscape)").matches;
        if (isPhoneLandscapeViewport() && !userDismissedLandscapeRef.current) {
          setIsFullscreen(true);
          return;
        }
        if (!landscapeQuery) {
          userDismissedLandscapeRef.current = false;
          setIsFullscreen(false);
          unlockOrientation();
          resetPortraitViewport();
        }
      }, 160);
    }

    syncLandscape();
    window.addEventListener("resize", syncLandscape);
    window.addEventListener("orientationchange", syncLandscape);
    window.visualViewport?.addEventListener("resize", syncLandscape);
    return () => {
      if (settleTimer) clearTimeout(settleTimer);
      window.removeEventListener("resize", syncLandscape);
      window.removeEventListener("orientationchange", syncLandscape);
      window.visualViewport?.removeEventListener("resize", syncLandscape);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.classList.toggle("chart-landscape-active", isFullscreen);
    if (!isFullscreen) {
      document.body.style.removeProperty("position");
      document.body.style.removeProperty("top");
      window.scrollTo(0, 0);
    }
    return () => document.body.classList.remove("chart-landscape-active");
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) setLandscapeDockOpen(false);
  }, [isFullscreen]);

  // Escape closes landscape drawer first, then exits immersive chart
  useEffect(() => {
    if (!isFullscreen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (landscapeDockOpen) {
        setLandscapeDockOpen(false);
        return;
      }
      userDismissedLandscapeRef.current = true;
      setIsFullscreen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen, landscapeDockOpen]);

  useEffect(() => {
    setPendingTfKey(null);
    setRouteFallbackMessage(null);
  }, [data.timeframeKey]);

  useEffect(() => {
    if (!pendingTfKey || pendingTfKey === data.timeframeKey) return;
    const timer = setTimeout(() => {
      setPendingTfKey(null);
      setRouteFallbackMessage("Still refreshing. Showing the last stable chart while AXE retries.");
    }, ROUTE_PENDING_VISUAL_BUDGET_MS);
    return () => clearTimeout(timer);
  }, [pendingTfKey, data.timeframeKey]);

  useEffect(() => {
    if (!routeFallbackMessage) return;
    const timer = setTimeout(() => setRouteFallbackMessage(null), 8_000);
    return () => clearTimeout(timer);
  }, [routeFallbackMessage]);

  useEffect(() => {
    for (const option of CHART_TF_OPTIONS) {
      if (option.key === data.timeframeKey) continue;
      router.prefetch(buildHref(accountId, data.symbol, option.key));
    }
  }, [accountId, data.symbol, data.timeframeKey, router]);

  // Annotations
  const [annotations, setAnnotations] = useState<ChartAnnotation[]>([]);
  const [annotationsLoadedKey, setAnnotationsLoadedKey] = useState<string | null>(null);
  const [drawingMode, setDrawingMode] = useState<DrawingMode>(null);
  const drawingPointsRef = useRef<AnnotationPoint[]>([]);
  const [drawingHint, setDrawingHint] = useState<string | null>(null);
  const [snapshotMessage, setSnapshotMessage] = useState<string | null>(null);
  const [scaleModeIndex, setScaleModeIndex] = useState(0);
  const [toolRailOpen, setToolRailOpen] = useState(false);
  const [indicatorCardOpen, setIndicatorCardOpen] = useState(false);
  const [activeToolFlags, setActiveToolFlags] = useState<Record<string, boolean>>({});
  const [indicatorToolFlags, setIndicatorToolFlags] = useState<Record<string, boolean>>({});
  // How many order blocks to render per direction. Default 1 bullish + 1
  // bearish; user can pick 2 or 3 each side via the small picker that
  // appears when OB is active. Persisted per device.
  const [orderBlockCount, setOrderBlockCount] = useState<1 | 2 | 3>(1);
  // Same idea for iFVGs. Default 1 each side; picker appears when iFVG
  // is active.
  const [inverseFvgCount, setInverseFvgCount] = useState<1 | 2 | 3>(1);
  // FVG count picker — mirrors OB / iFVG so the chart feels consistent.
  const [fvgCount, setFvgCount] = useState<1 | 2 | 3>(1);
  // Project count: how many of each indicator extend forward when the
  // future-projection cursor is on. 1 = only the latest each side.
  const [projectionCount, setProjectionCount] = useState<1 | 2 | 3>(1);
  // MA period + type — user-configurable via the indicator picker. The
  // four periods mirror MT5's standard lines; EMA toggle gives traders
  // the faster-reacting alternative they often prefer.
  const [maPeriod, setMaPeriod] = useState<9 | 20 | 50 | 200>(20);
  const [maType, setMaType] = useState<"sma" | "ema">("sma");
  // Auto-Fib source mode:
  //   "auto"   — most recent good trend leg on the active TF (default)
  //   "swing"  — latest SH ↔ SL pair from the swing-dot detection
  //   "pd"     — previous day's range, PDH ↔ PDL
  //   "sd"     — Supply / Demand: latest swing High ↔ latest swing Low,
  //              same anchors the S/D indicator uses, so band edges and
  //              fib 0% / 100% line up exactly. Geometrically identical
  //              to "swing" with offset 0; kept as a separate mode so
  //              the picker reflects intent ("anchor to S/D bands").
  type FibMode = "auto" | "swing" | "pd" | "sd";
  const [fibMode, setFibMode] = useState<FibMode>("auto");
  const [fibSwingOffset, setFibSwingOffset] = useState<0 | 1 | 2 | 3>(0);

  // Hydrate SMC + indicator prefs per account + symbol whenever either changes.
  useEffect(() => {
    try {
      seedGlobalsFromSymbol(accountId, data.symbol);
      const rawOb = Number(localStorage.getItem("axe.chart.obCount") ?? "");
      if (rawOb === 1 || rawOb === 2 || rawOb === 3) setOrderBlockCount(rawOb);
      const rawIfvg = Number(localStorage.getItem("axe.chart.ifvgCount") ?? "");
      if (rawIfvg === 1 || rawIfvg === 2 || rawIfvg === 3) setInverseFvgCount(rawIfvg);
      const rawFvg = Number(localStorage.getItem("axe.chart.fvgCount") ?? "");
      if (rawFvg === 1 || rawFvg === 2 || rawFvg === 3) setFvgCount(rawFvg);
      const rawProj = Number(localStorage.getItem("axe.chart.projectionCount") ?? "");
      if (rawProj === 1 || rawProj === 2 || rawProj === 3) setProjectionCount(rawProj);
      const rawMaPeriod = Number(localStorage.getItem("axe.chart.maPeriod") ?? "");
      if (rawMaPeriod === 9 || rawMaPeriod === 20 || rawMaPeriod === 50 || rawMaPeriod === 200) {
        setMaPeriod(rawMaPeriod);
      }
      const rawMaType = localStorage.getItem("axe.chart.maType");
      if (rawMaType === "sma" || rawMaType === "ema") setMaType(rawMaType);
      const rawIndicatorFlags = localStorage.getItem("axe.chart.indicatorFlags");
      if (rawIndicatorFlags) {
        const parsed = JSON.parse(rawIndicatorFlags) as Record<string, unknown>;
        setIndicatorToolFlags({
          volume: Boolean(parsed.volume),
          ma: Boolean(parsed.ma),
          macd: Boolean(parsed.macd),
          bollinger: Boolean(parsed.bollinger),
          rsi: Boolean(parsed.rsi),
          vwap: Boolean(parsed.vwap),
          poc: Boolean(parsed.poc),
        });
      } else {
        setIndicatorToolFlags({});
      }
      const rawSmcFlags = localStorage.getItem("axe.chart.smcFlags");
      if (rawSmcFlags) {
        const parsed = JSON.parse(rawSmcFlags) as Record<string, unknown>;
        setActiveToolFlags({
          structure: Boolean(parsed.structure),
          orderBlocks: Boolean(parsed.orderBlocks),
          fvg: Boolean(parsed.fvg),
          ifvg: Boolean(parsed.ifvg),
          pdh: Boolean(parsed.pdh),
          pdl: Boolean(parsed.pdl),
          pdq: Boolean(parsed.pdq),
          sessionOpen: Boolean(parsed.sessionOpen),
          swingPoints: Boolean(parsed.swingPoints),
          supplyDemand: Boolean(parsed.supplyDemand),
          sweeps: Boolean(parsed.sweeps),
          equalHL: Boolean(parsed.equalHL),
          premiumDiscount: Boolean(parsed.premiumDiscount),
          pwhl: Boolean(parsed.pwhl),
          pmhl: Boolean(parsed.pmhl),
          midnightOpen: Boolean(parsed.midnightOpen),
          sessions: Boolean(parsed.sessions),
          killzones: Boolean(parsed.killzones),
          openingGaps: Boolean(parsed.openingGaps),
          vwapBands: Boolean(parsed.vwapBands),
          rsiDivergence: Boolean(parsed.rsiDivergence),
          macdDivergence: Boolean(parsed.macdDivergence),
          candlePatterns: Boolean(parsed.candlePatterns),
          chartPatterns: Boolean(parsed.chartPatterns),
          autoTrendlines: Boolean(parsed.autoTrendlines),
          trendlineBreaks: Boolean(parsed.trendlineBreaks),
          ictMacros: Boolean(parsed.ictMacros),
        });
      } else {
        setActiveToolFlags({});
      }
      const rawFib = localStorage.getItem("axe.chart.fibMode");
      if (rawFib === "auto" || rawFib === "swing" || rawFib === "pd" || rawFib === "sd") {
        setFibMode(rawFib);
      } else if (rawFib === "pd_band") {
        setFibMode("sd");
        try { writeSymbolPref(accountId, data.symbol, "axe.chart.fibMode", "sd"); } catch { /* ignore */ }
      }
      const rawFibSwing = Number(localStorage.getItem("axe.chart.fibSwingOffset") ?? "");
      if (rawFibSwing === 0 || rawFibSwing === 1 || rawFibSwing === 2 || rawFibSwing === 3) {
        setFibSwingOffset(rawFibSwing);
      }
    } catch {
      /* localStorage may be blocked */
    }
    // `syncedPrefs` re-runs this once the server's setup has been adopted:
    // the values are in localStorage by then, and without it the indicator
    // and SMC toggles would keep this device's state until an account or
    // symbol switch happened to re-read them.
  }, [accountId, data.symbol, syncedPrefs]);

  // ── Cache candles to localStorage so the next visit renders instantly ──
  useEffect(() => {
    if (data.candles.length > 0 && data.failure === "ok") {
      writeCachedChart(data);
    }
  }, [data]);

  // ── Prefetch adjacent timeframes for instant TF switches ──
  useEffect(() => {
    if (data.failure !== "ok" || data.candles.length === 0) return;
    // Wait until after first paint, then prefetch adjacent TF routes
    const id = requestAnimationFrame(() => {
      const uncached = prefetchTimeframes(data.timeframeKey, data.symbol);
      for (const tf of uncached) {
        router.prefetch(buildHref(accountId, data.symbol, tf));
      }
    });
    return () => cancelAnimationFrame(id);
  }, [data.timeframeKey, data.symbol, data.failure, data.candles.length, router, accountId]);

  const updateOrderBlockCount = useCallback((next: 1 | 2 | 3) => {
    setOrderBlockCount(next);
    try {
      savePref("axe.chart.obCount", String(next));
    } catch {
      /* ignore */
    }
  }, [savePref]);
  const updateInverseFvgCount = useCallback((next: 1 | 2 | 3) => {
    setInverseFvgCount(next);
    try {
      savePref("axe.chart.ifvgCount", String(next));
    } catch {
      /* ignore */
    }
  }, [savePref]);
  const updateFvgCount = useCallback((next: 1 | 2 | 3) => {
    setFvgCount(next);
    try {
      savePref("axe.chart.fvgCount", String(next));
    } catch {
      /* ignore */
    }
  }, [savePref]);
  const updateProjectionCount = useCallback((next: 1 | 2 | 3) => {
    setProjectionCount(next);
    try {
      savePref("axe.chart.projectionCount", String(next));
    } catch {
      /* ignore */
    }
  }, [savePref]);
  const toggleMaType = useCallback(() => {
    setMaType((prev) => {
      const next = prev === "sma" ? "ema" : "sma";
      try {
        savePref("axe.chart.maType", next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [savePref]);
  // Persist + apply on change. The actual "rebuild the fib annotation
  // when the mode changes while a Fib is active" hook lives further down,
  // because it needs `executeActionByType` and `annotations` in scope.
  const updateFibMode = useCallback((next: FibMode) => {
    setFibMode(next);
    try {
      savePref("axe.chart.fibMode", next);
    } catch {
      /* ignore */
    }
  }, [savePref]);
  const updateFibSwingOffset = useCallback((next: 0 | 1 | 2 | 3) => {
    setFibSwingOffset(next);
    try {
      savePref("axe.chart.fibSwingOffset", String(next));
    } catch {
      /* ignore */
    }
  }, [savePref]);

  // Per-fib left/right extension toggles. The fib layer reads
  // `settings.extendLeft` / `settings.extendRight` and clamps the
  // rendered line accordingly; toggling here mutates EVERY fib on the
  // chart in lockstep so the user has one source of truth even if the
  // auto-fib has been re-built between toggles. Persisted via the
  // existing annotation save path (saveAnnotations hooks inside
  // updateAnnotation).
  const setFibExtendOnAll = useCallback(
    (axis: "extendLeft" | "extendRight", value: boolean) => {
      setAnnotations((prev) => {
        let mutated = false;
        const next = prev.map((ann) => {
          if (ann.type !== "fib_retracement") return ann;
          const settings = (ann.settings ?? {}) as Record<string, unknown>;
          if (Boolean(settings[axis]) === value) return ann;
          mutated = true;
          return {
            ...ann,
            settings: { ...settings, [axis]: value },
            updatedAt: new Date().toISOString(),
          };
        });
        if (!mutated) return prev;
        saveAnnotations(drawingSymbol, drawingTf, next);
        return next;
      });
    },
    [drawingSymbol, drawingTf],
  );

  // MT5-style resizable indicator panes. Defaults match what we previously
  // hard-coded; users can drag the divider on top of each pane to taste.
  const [paneHeights, setPaneHeights] = useState<Record<PaneMode, number>>({
    volume: 108,
    rsi: 120,
    macd: 112,
    stoch: 120,
    adx: 120,
  });

  const setPaneHeight = useCallback((mode: PaneMode, next: number) => {
    setPaneHeights((prev) => ({ ...prev, [mode]: next }));
    try {
      savePref(paneHeightKey(mode), String(Math.round(next)));
    } catch {
      /* ignore — best-effort persistence */
    }
  }, [savePref]);

  // Indicator pane display order — persisted per account + symbol.
  const [paneOrder, setPaneOrder] = useState<PaneMode[]>(PANE_MODE_DEFAULT);

  useEffect(() => {
    try {
      // One loop over the modes rather than a line per pane: the three-line
      // version silently left a new pane unreadable from storage.
      setPaneHeights((prev) => {
        const next = { ...prev };
        for (const mode of PANE_MODE_DEFAULT) {
          const stored = Number(localStorage.getItem(paneHeightKey(mode)) ?? "");
          if (Number.isFinite(stored) && stored >= 70) next[mode] = stored;
        }
        return next;
      });
      const storedPaneOrder = localStorage.getItem("axe.chart.paneOrder");
      if (storedPaneOrder) {
        const order = normalizePaneOrder(JSON.parse(storedPaneOrder) as unknown);
        if (order) setPaneOrder(order);
      }
    } catch {
      /* localStorage may be blocked */
    }
  }, [accountId, data.symbol]);

  const movePaneInOrder = useCallback((mode: PaneMode, dir: -1 | 1) => {
    setPaneOrder((prev) => {
      const idx = prev.indexOf(mode);
      if (idx < 0) return prev;
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= prev.length) return prev;
      const next = [...prev];
      [next[idx]!, next[swapIdx]!] = [next[swapIdx]!, next[idx]!];
      try { savePref("axe.chart.paneOrder", JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  }, [savePref]);

  const hasFibAnnotation = useMemo(
    () => annotations.some((a) => a.type === "fib_retracement"),
    [annotations],
  );
  // Derived state for the extend ← / extend → pills: a pill is "on" if
  // EVERY fib annotation has that flag set. With a single auto-fib on
  // the chart (the common case) this collapses to that fib's state; if
  // the user has multiple fibs and mixed flags, the pill renders as
  // "off" and toggling it sets the flag on every fib at once.
  const allFibsExtendLeft = useMemo(() => {
    const fibs = annotations.filter((a) => a.type === "fib_retracement");
    if (fibs.length === 0) return false;
    return fibs.every((a) => Boolean((a.settings ?? {} as Record<string, unknown>).extendLeft));
  }, [annotations]);
  const allFibsExtendRight = useMemo(() => {
    const fibs = annotations.filter((a) => a.type === "fib_retracement");
    if (fibs.length === 0) return false;
    return fibs.every((a) => Boolean((a.settings ?? {} as Record<string, unknown>).extendRight));
  }, [annotations]);
  const hasTrendAnnotation = useMemo(
    () => annotations.some((a) => a.type === "trendline"),
    [annotations],
  );
  // MT5-style "future projection" cursor — shared between the indicator
  // layer (extends iFVG/OB/FVG forward) and the fib/trendline annotation
  // layers (project lines past the last candle). Stored in pixel space
  // for the active chart frame.
  const [futureProjectionX, setFutureProjectionX] = useState<number | null>(null);
  const [futureCursorEnabled, setFutureCursorEnabled] = useState(true);
  const futureCursorStorageKey = useMemo(
    () => `axe.chart.futureCursor.${data.symbol}.${data.timeframeKey}`,
    [data.symbol, data.timeframeKey],
  );

  // Slide-out drawers — order book and news/intel both open from the
  // chart's left edge so the chart frame itself never repaints when the
  // user toggles them. Only one drawer is shown at a time so the chart
  // remains usable behind the dim layer.
  const [orderBookOpen, setOrderBookOpen] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const openOrderBook = useCallback(() => {
    setNewsOpen(false);
    setOrderBookOpen(true);
  }, []);
  const openNews = useCallback(() => {
    setOrderBookOpen(false);
    setNewsOpen(true);
  }, []);

  const [pendingOrderSide, setPendingOrderSide] = useState<"buy" | "sell">("buy");
  const [pendingOrderPrice, setPendingOrderPrice] = useState<number | null>(data.lastPrice);
  const [pendingStopLossPrice, setPendingStopLossPrice] = useState<number | null>(null);
  const [pendingTakeProfitPrice, setPendingTakeProfitPrice] = useState<number | null>(null);
  const [pendingOrderVisible, setPendingOrderVisible] = useState(false);
  const [tradeVolume, setTradeVolume] = useState("0.10");
  const [executionMode, setExecutionMode] = useState<"market" | "pending">("market");
  const [pendingOrderType, setPendingOrderType] = useState<OrderTicketType>("market");
  const [orderTypeMenuOpen, setOrderTypeMenuOpen] = useState(false);
  const [lotMenuOpen, setLotMenuOpen] = useState(false);
  const [lotVolumeDraft, setLotVolumeDraft] = useState("0.10");
  const [deviationPoints] = useState(10);
  const [oneClickVisible, setOneClickVisible] = useState(false);
  const [pendingSheetExpanded, setPendingSheetExpanded] = useState(false);
  const executionSwipeStartYRef = useRef<number | null>(null);
  const [firedAlert, setFiredAlert] = useState<AlertFiredEvent | null>(null);

  // Order send wiring — demo fills locally, live opens a confirm modal that
  // POSTs to /api/mt5/order. `enabled` is server-persisted; armed window
  // is per-device. See liveTradingFlag.ts for the split-storage model.
  const liveTrading = useLiveTradingFlag(liveTradingEnabled);
  const slTpModifyPref = useInstantSlTpModify(instantSlTpModify);
  const [slTpDrafts, setSlTpDrafts] = useState<Record<string, SlTpDraft>>({});
  const [confirmSlTpSignal, setConfirmSlTpSignal] = useState(0);
  const [activeSlTpDraftKey, setActiveSlTpDraftKey] = useState<string | null>(null);
  const isAlpacaAccount = data.account?.connectionMethod === "cloud_alpaca";
  const demoBook = useDemoPositions(
    data.account?.brokerAccountId ?? null,
    data.symbol,
    livePrice,
  );
  const [orderConfirmInput, setOrderConfirmInput] = useState<OrderConfirmInput | null>(null);
  const [orderConfirmStatus, setOrderConfirmStatus] = useState<OrderConfirmStatus>({ kind: "idle" });
  const [tradeToast, setTradeToast] = useState<{
    kind: "demo" | "live" | "info" | "error";
    title: string;
    body?: string;
  } | null>(null);
  const slTpDraftCount = Object.keys(slTpDrafts).length;
  const hasSlTpDrafts = slTpDraftCount > 0;
  const triggerSlTpConfirm = useCallback(() => {
    if (!hasSlTpDrafts) return;
    setConfirmSlTpSignal((v) => v + 1);
    vibrate("medium");
    playSound("tap");
  }, [hasSlTpDrafts, vibrate, playSound]);
  const handleDemoOrderFill = useCallback(
    (input: {
      symbol: string;
      side: "buy" | "sell";
      volume: number;
      entryPrice: number;
      stopLoss: number | null;
      takeProfit: number | null;
    }) => {
      demoBook.open(input);
      setTradeToast({
        kind: "demo",
        title: `Demo ${input.side.toUpperCase()} ${input.symbol} filled`,
        body: `${input.volume.toFixed(2)} lots @ ${formatBrokerPrice(data.brokerSymbol, input.entryPrice)} — pending order triggered.`,
      });
    },
    [data.brokerSymbol, demoBook],
  );
  const demoPending = useDemoPendingOrders(
    data.account?.brokerAccountId ?? null,
    data.symbol,
    livePrice,
    handleDemoOrderFill,
  );

  // Auto-clear toast after 4s.
  useEffect(() => {
    if (!tradeToast) return;
    const id = setTimeout(() => setTradeToast(null), 4_000);
    return () => clearTimeout(id);
  }, [tradeToast]);

  // First demo visit: surface the MT5-style execution bar automatically.
  useEffect(() => {
    if (!isDemoAccount || typeof window === "undefined") return;
    const key = "axe.chart.demo.oneclick";
    if (window.localStorage.getItem(key) === "1") return;
    window.localStorage.setItem(key, "1");
    setOneClickVisible(true);
  }, [isDemoAccount]);

  // iPad: tuck nav away when execution bar opens so buy/sell row isn't stacked under tabs.
  useEffect(() => {
    if (!isTabletLayout || !oneClickVisible || !tabletNavCollapse) return;
    collapseTabletNav();
  }, [collapseTabletNav, isTabletLayout, oneClickVisible, tabletNavCollapse]);

  const showPendingTradePlan = useCallback(
    (side: "buy" | "sell", type?: PendingOrderTicketType) => {
      const market = livePrice ?? data.lastPrice ?? pendingOrderPrice;
      const distance = draggablePlanDistance(data.candles, market);
      const orderType = type ?? (side === "buy" ? "buy_limit" : "sell_limit");
      const isLimit = orderType === "buy_limit" || orderType === "sell_limit";
      const isStop = orderType === "buy_stop" || orderType === "sell_stop";

      let entry = market;
      if (market != null && Number.isFinite(market)) {
        if (isLimit) {
          entry = side === "buy" ? market - distance : market + distance;
        } else if (isStop) {
          entry = side === "buy" ? market + distance : market - distance;
        }
      }

      setPendingOrderSide(side);
      setExecutionMode("pending");
      setPendingOrderType(orderType);
      setPendingOrderVisible(true);
      setPendingSheetExpanded(false);
      if (entry != null && Number.isFinite(entry)) {
        const sideChanged = side !== pendingOrderSide;
        setPendingOrderPrice(entry);
        setPendingStopLossPrice((prev) =>
          prev != null && !sideChanged ? prev : side === "buy" ? entry - distance : entry + distance,
        );
        setPendingTakeProfitPrice((prev) =>
          prev != null && !sideChanged ? prev : side === "buy" ? entry + distance * 1.6 : entry - distance * 1.6,
        );
      }
    },
    [data.candles, data.lastPrice, livePrice, pendingOrderPrice, pendingOrderSide],
  );

  const dismissExecutionBar = useCallback(
    (withFeedback = true) => {
      setOneClickVisible(false);
      setExecutionMode("market");
      setPendingOrderVisible(false);
      setLotMenuOpen(false);
      setOrderTypeMenuOpen(false);
      setPendingSheetExpanded(false);
      if (withFeedback) {
        vibrate("light");
        playSound("tap");
      }
    },
    [playSound, vibrate],
  );

  const toggleOneClickTrade = useCallback(() => {
    if (oneClickVisible) {
      dismissExecutionBar(false);
    } else {
      setOneClickVisible(true);
      setExecutionMode("market");
      setPendingOrderVisible(false);
    }
    vibrate("light");
    playSound("tap");
  }, [dismissExecutionBar, oneClickVisible, vibrate, playSound]);

  const togglePendingTrade = useCallback(() => {
    if (executionMode === "pending" && pendingOrderVisible) {
      dismissExecutionBar(false);
    } else {
      setOneClickVisible(true);
      showPendingTradePlan(pendingOrderSide, pendingOrderSide === "buy" ? "buy_limit" : "sell_limit");
    }
    vibrate("light");
    playSound("tap");
  }, [
    dismissExecutionBar,
    executionMode,
    pendingOrderVisible,
    pendingOrderSide,
    showPendingTradePlan,
    vibrate,
    playSound,
  ]);

  /**
   * Auto-flip buy/sell side when dragging the pending entry price line.
   * Limit orders: entry below live → buy_limit, entry above live → sell_limit.
   * Stop orders:  entry above live → buy_stop,  entry below live → sell_stop.
   */
  const handlePendingEntryPriceChange = useCallback(
    (newPrice: number) => {
      setPendingOrderPrice(newPrice);
      const ref = livePrice ?? data.lastPrice;
      if (ref == null || !Number.isFinite(ref)) return;
      const isStop = pendingOrderType === "buy_stop" || pendingOrderType === "sell_stop";
      if (isStop) {
        if (newPrice > ref && pendingOrderType !== "buy_stop") {
          setPendingOrderSide("buy");
          setPendingOrderType("buy_stop");
        } else if (newPrice < ref && pendingOrderType !== "sell_stop") {
          setPendingOrderSide("sell");
          setPendingOrderType("sell_stop");
        }
      } else {
        if (newPrice < ref && pendingOrderType !== "buy_limit") {
          setPendingOrderSide("buy");
          setPendingOrderType("buy_limit");
        } else if (newPrice > ref && pendingOrderType !== "sell_limit") {
          setPendingOrderSide("sell");
          setPendingOrderType("sell_limit");
        }
      }
    },
    [livePrice, data.lastPrice, pendingOrderType],
  );

  const tradeVolumeNum = useMemo(() => {
    const n = Number.parseFloat(tradeVolume);
    return Number.isFinite(n) && n > 0 ? n : 0.1;
  }, [tradeVolume]);

  /**
   * The "Send" pill on the pending plan overlay funnels through this. Branches:
   *   - Demo account → instant virtual fill (no broker contact).
   *   - Live account, flag off → toast + soft CTA pointing to /settings.
   *   - Live account, flag on → open ChartOrderConfirm; modal posts to API.
   */
  const handleSendCurrentPlan = useCallback((override?: {
    side?: "buy" | "sell";
    orderType?: OrderTicketType;
    entryPrice?: number | null;
  }) => {
    const orderType = override?.orderType ?? pendingOrderType;
    const side = override?.side ?? pendingOrderSide;
    const isMarketOrder = orderType === "market";
    const entry = isMarketOrder
      ? (override?.entryPrice ?? livePrice ?? data.lastPrice ?? null)
      : (override?.entryPrice ?? pendingOrderPrice ?? livePrice ?? data.lastPrice ?? null);
    if (entry == null || !Number.isFinite(entry)) {
      setTradeToast({
        kind: "error",
        title: "No live price yet",
        body: isMarketOrder
          ? "Wait for the next tick before sending a market order."
          : "Wait for the next tick before setting a pending order.",
      });
      return;
    }
    if (tradeVolumeNum <= 0) {
      setTradeToast({ kind: "error", title: "Pick a volume" });
      return;
    }

    if (isDemoAccount) {
      if (!isMarketOrder) {
        const pendType = pendingOrderType;
        if (
          pendType !== "buy_limit" &&
          pendType !== "sell_limit" &&
          pendType !== "buy_stop" &&
          pendType !== "sell_stop"
        ) {
          setTradeToast({ kind: "error", title: "Pick a limit or stop type" });
          return;
        }
        const placed = demoPending.place({
          symbol: data.symbol,
          type: pendType,
          side,
          volume: tradeVolumeNum,
          openPrice: entry,
          stopLoss: pendingStopLossPrice,
          takeProfit: pendingTakeProfitPrice,
        });
        if (placed) {
          setPendingOrderVisible(false);
          setTradeToast({
            kind: "demo",
            title: `Demo ${orderTypeLabel(pendType)} placed`,
            body: `${tradeVolumeNum.toFixed(2)} lots @ ${formatBrokerPrice(data.brokerSymbol, entry)}. Resting on chart — tap line to adjust.`,
          });
        } else {
          setTradeToast({
            kind: "error",
            title: "Couldn't place demo order",
            body: "Try reloading the chart.",
          });
        }
        return;
      }

      const opened = demoBook.open({
        symbol: data.symbol,
        side,
        volume: tradeVolumeNum,
        entryPrice: entry,
        stopLoss: pendingStopLossPrice,
        takeProfit: pendingTakeProfitPrice,
      });
      if (opened) {
        setPendingOrderVisible(false);
        setTradeToast({
          kind: "demo",
          title: `Demo ${side.toUpperCase()} ${data.symbol} market filled`,
          body: `${tradeVolumeNum.toFixed(2)} lots @ ${formatBrokerPrice(data.brokerSymbol, entry)}. Virtual position only — no broker order sent.`,
        });
      } else {
        setTradeToast({
          kind: "error",
          title: "Couldn't open demo position",
          body: "Try reloading the chart.",
        });
      }
      return;
    }

    // Live broker path (MT5 or Alpaca paper)
    if (!isAlpacaAccount && !liveTrading.enabled) {
      setTradeToast({
        kind: "info",
        title: "Live trading is OFF",
        body: "Open Settings → Live trading to send real broker orders. Demo paper trading still works without this.",
      });
      return;
    }

    setOrderConfirmStatus({ kind: "idle" });
    setOrderConfirmInput({
      symbol: data.symbol,
      brokerSymbol: data.brokerSymbol,
      side,
      orderType,
      volume: tradeVolumeNum,
      digits: priceDigitsForSymbol(data.brokerSymbol),
      openPrice: isMarketOrder ? null : entry,
      livePrice,
      stopLoss: isMarketOrder ? null : pendingStopLossPrice,
      takeProfit: isMarketOrder ? null : pendingTakeProfitPrice,
      slippagePoints: deviationPoints,
      accountLabel: data.account?.label ?? "MT5 Account",
      volumeUnit: isAlpacaAccount ? "shares" : "lots",
    });
  }, [
    data.account?.label,
    data.brokerSymbol,
    data.lastPrice,
    data.symbol,
    demoBook,
    demoPending,
    deviationPoints,
    isAlpacaAccount,
    isDemoAccount,
    liveTrading.enabled,
    livePrice,
    pendingOrderPrice,
    pendingOrderSide,
    pendingOrderType,
    pendingStopLossPrice,
    pendingTakeProfitPrice,
    tradeVolumeNum,
  ]);

  const sendLiveConfirmedOrder = useCallback(async () => {
    const brokerAccountId = data.account?.brokerAccountId;
    if (!orderConfirmInput || !brokerAccountId) return;
    setOrderConfirmStatus({ kind: "sending" });
    try {
      const endpoint = isAlpacaAccount ? "/api/alpaca/order" : "/api/mt5/order";
      const body = isAlpacaAccount
        ? {
            brokerAccountId,
            symbol: orderConfirmInput.brokerSymbol,
            side: orderConfirmInput.side,
            orderType: orderConfirmInput.orderType,
            volume: orderConfirmInput.volume,
            openPrice: orderConfirmInput.openPrice,
            stopLoss: orderConfirmInput.stopLoss,
            takeProfit: orderConfirmInput.takeProfit,
          }
        : {
            brokerAccountId,
            symbol: orderConfirmInput.brokerSymbol,
            side: orderConfirmInput.side,
            orderType: orderConfirmInput.orderType,
            volume: orderConfirmInput.volume,
            openPrice: orderConfirmInput.openPrice,
            stopLoss: orderConfirmInput.stopLoss,
            takeProfit: orderConfirmInput.takeProfit,
            slippage: orderConfirmInput.slippagePoints,
            comment: "AXE",
          };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        stringCode?: string;
        orderId?: string;
        positionId?: string;
        code?: string;
      };
      if (res.ok && payload.ok) {
        const unit = isAlpacaAccount ? "shares" : "lots";
        setOrderConfirmStatus({
          kind: "ok",
          message: `${orderConfirmInput.side.toUpperCase()} sent — ${
            isAlpacaAccount ? "Alpaca accepted" : payload.stringCode ?? "TRADE_RETCODE_DONE"
          }${payload.orderId ? ` · order ${payload.orderId}` : payload.positionId ? ` · position ${payload.positionId}` : ""}.`,
        });
        setPendingOrderVisible(false);
        setTimeout(() => {
          setOrderConfirmInput(null);
          setOrderConfirmStatus({ kind: "idle" });
          setTradeToast({
            kind: "live",
            title: `${orderConfirmInput.side.toUpperCase()} ${orderConfirmInput.symbol} sent`,
            body: `${orderConfirmInput.volume.toFixed(2)} ${unit} — broker accepted the order.`,
          });
        }, 1_200);
      } else {
        setOrderConfirmStatus({
          kind: "error",
          message:
            payload.message ??
            (res.status >= 500 ? "Broker is unreachable. No order sent." : "Order rejected by the broker."),
        });
      }
    } catch (err) {
      setOrderConfirmStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Network error — no order sent.",
      });
    }
  }, [data.account?.brokerAccountId, isAlpacaAccount, orderConfirmInput]);

  // Load saved annotations when symbol/tf changes (local-first, then sync).
  // Keys follow the displayed chart, falling back to the cookie-backed
  // ActiveSession so /chart without query params still restores drawings.
  useEffect(() => {
    const symbol = drawingSymbol;
    const timeframe = drawingTf;
    queueMicrotask(() => {
      setAnnotations(loadAnnotations(symbol, timeframe));
      setAnnotationsLoadedKey(`${symbol}|${timeframe}`);
      setDrawingMode(null);
      drawingPointsRef.current = [];
      setDrawingHint(null);
      setPendingOrderVisible(false);
      setPendingStopLossPrice(null);
      setPendingTakeProfitPrice(null);
    });
    let cancelled = false;
    void hydrateAnnotations(symbol, timeframe).then((list) => {
      if (cancelled) return;
      setAnnotations(list);
    });
    return () => {
      cancelled = true;
    };
  }, [drawingSymbol, drawingTf, data.account?.brokerAccountId]);

  useEffect(() => {
    patchActiveSession({
      accountId: data.account?.brokerAccountId ?? null,
      accountLabel: data.account?.label ?? null,
      accountType: accountTypeFromBroker({
        label: data.account?.label,
        mt5Server: data.account?.mt5Server,
        connectionMethod: data.account?.connectionMethod,
      }),
      symbol: data.symbol,
      timeframe: data.timeframeKey,
      lastTab: "chart",
    });
  }, [data.account?.brokerAccountId, data.account?.connectionMethod, data.account?.label, data.account?.mt5Server, data.symbol, data.timeframeKey]);

  useEffect(() => {
    setPendingOrderPrice((prev) => prev ?? data.lastPrice);
  }, [data.lastPrice]);

  // Lock page scroll on chart — only the canvas/panes should pan.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!oneClickVisible) {
      setLotMenuOpen(false);
      setOrderTypeMenuOpen(false);
    }
  }, [oneClickVisible]);

  // Keep portrait viewport stable when the execution bar opens/closes.
  useEffect(() => {
    if (typeof window === "undefined" || isFullscreen) return;
    const timer = window.setTimeout(() => window.scrollTo(0, 0), 120);
    return () => window.clearTimeout(timer);
  }, [oneClickVisible, executionMode, pendingOrderVisible, isFullscreen]);

  useEffect(() => {
    if (lotMenuOpen) setLotVolumeDraft(tradeVolume);
  }, [lotMenuOpen, tradeVolume]);

  // Live mirror of the last candle so the indicator panes (RSI/Volume) can
  // tick in lockstep with the candle stream instead of staying frozen on the
  // server-rendered snapshot. We seed it from data.candles so the very first
  // tick already has somewhere to land.
  const [liveLastCandle, setLiveLastCandle] = useState<{
    time: string;
    open: number;
    high: number;
    low: number;
    close: number;
    tickVolume?: number;
    volume?: number;
  } | null>(() => {
    const last = data.candles[data.candles.length - 1];
    return last ? { ...last } : null;
  });

  // When data.candles changes (symbol/tf navigation), reseed the live mirror
  // from the new history so we don't bleed the previous symbol's state.
  useEffect(() => {
    const last = data.candles[data.candles.length - 1];
    setLiveLastCandle(last ? { ...last } : null);
  }, [data.candles]);

  // Recent candle TIMES (unix seconds) used by FutureProjectionCursor to
  // measure pixel-per-bar reliably. Recomputed when the candle stream
  // changes so live appended bars are reflected immediately.
  const recentCandleTimes = useMemo<number[]>(() => {
    const times: number[] = [];
    const slice = data.candles.slice(-16);
    for (const candle of slice) {
      const ms = Date.parse(candle.time);
      if (!Number.isNaN(ms)) times.push(Math.floor(ms / 1000));
    }
    return times;
  }, [data.candles]);

  // Merge the live last candle into the historical array. RSI/Volume read
  // this so they reflect every tick that comes in.
  const liveCandles = useMemo(() => {
    if (!liveLastCandle || data.candles.length === 0) return data.candles;
    const lastIdx = data.candles.length - 1;
    const lastTime = data.candles[lastIdx]?.time;
    if (lastTime === liveLastCandle.time) {
      const merged = data.candles.slice(0, lastIdx);
      merged.push({ ...data.candles[lastIdx], ...liveLastCandle });
      return merged;
    }
    // Newer candle — append.
    return [...data.candles, liveLastCandle];
  }, [data.candles, liveLastCandle]);

  // Standalone in-app alert evaluator. Runs whether or not TradingOS is
  // online. The chart's live tick stream is the source of truth.
  const { evaluate: evaluateAlerts } = useAlertEvaluator({
    enabled: liveEnabled,
    symbol: data.symbol,
    cooldownSeconds: 60,
    onFire: (event) => {
      setFiredAlert(event);
      setSnapshotMessage(`Alert · ${event.message}`);
      setTimeout(() => setSnapshotMessage(null), 4_500);
    },
  });

  const onTick = useCallback(
    ({ mid, bid, ask, time }: { mid: number | null; bid: number | null; ask: number | null; time: string | null }) => {
      if (mid == null || !Number.isFinite(mid)) return;
      if (sessionState.state !== "open" && !eventFreshEnough(time)) return;
      setLiveBid(bid);
      setLiveAsk(ask);
      canvasRef.current?.applyTick(mid);
      // Update the mirrored last candle's close so RSI/Volume see live data.
      setLiveLastCandle((prev) => {
        if (!prev) return prev;
        const high = Math.max(prev.high, mid);
        const low = Math.min(prev.low, mid);
        const tickVolume = (prev.tickVolume ?? 0) + 1;
        return { ...prev, close: mid, high, low, tickVolume };
      });
      // Evaluate alerts every tick — cheap, and the hook handles cooldown.
      evaluateAlerts(mid);
      const now = Date.now();
      if (now - lastReactPriceAt.current >= TICK_REACT_THROTTLE_MS) {
        lastReactPriceAt.current = now;
        setLivePrice(mid);
        setLastTickAt(time ?? new Date().toISOString());
      }
    },
    [evaluateAlerts, sessionState.state],
  );

  const onCandleUpdate = useCallback(
    (candle: { time: string; open: number; high: number; low: number; close: number; tickVolume?: number; volume?: number }) => {
      if (sessionState.state !== "open" && !eventFreshEnough(candle.time)) return;
      canvasRef.current?.updateLastCandle(candle);
      // Mirror to React state so the indicator panes recompute on each
      // candle update — guarantees RSI / Volume tick live with the chart.
      setLiveLastCandle((prev) => {
        const sameBucket = prev?.time === candle.time;
        const canonicalClose = sameBucket && livePrice != null && Number.isFinite(livePrice)
          ? livePrice
          : candle.close;
        return {
          time: candle.time,
          open: candle.open,
          high: Math.max(candle.high, canonicalClose),
          low: Math.min(candle.low, canonicalClose),
          close: canonicalClose,
          tickVolume: candle.tickVolume,
          volume: candle.volume,
        };
      });
      // Candle close updates the candle body only. The visible quote stays
      // on the current bid/ask mid so candle-close and tick streams cannot
      // fight each other visually.
    },
    [livePrice, sessionState.state],
  );

  const onPositions = useCallback(({ total, onSymbol }: { total: number; onSymbol: LivePosition[] }) => {
    setLivePositionsCount((prev) => (prev === total ? prev : total));
    const next: ChartOverlayRow[] = onSymbol.map((p) => ({
      id: p.id,
      side: p.side,
      volume: p.volume,
      entryPrice: p.entryPrice,
      stopLoss: p.stopLoss,
      takeProfit: p.takeProfit,
      profit: p.profit,
      openTime: p.openTime,
      currentPrice: p.currentPrice,
    }));
    setOverlays((prev) => (sameOverlayRows(prev, next) ? prev : next));
  }, []);

  const onOrders = useCallback(({ onSymbol }: { total: number; onSymbol: LivePendingOrder[] }) => {
    const next: PendingOrderOverlay[] = onSymbol.map((o) => ({
      id: o.id,
      symbol: o.symbol,
      type: o.type,
      side: o.side,
      volume: o.volume,
      openPrice: o.openPrice,
      currentPrice: o.currentPrice,
      stopLoss: o.stopLoss,
      takeProfit: o.takeProfit,
      openTime: o.openTime,
    }));
    setPendingOrders((prev) => {
      if (prev.length === next.length && prev.every((p, i) => p.id === next[i]?.id && p.openPrice === next[i]?.openPrice && p.stopLoss === next[i]?.stopLoss && p.takeProfit === next[i]?.takeProfit)) return prev;
      return next;
    });
  }, []);

  const baseOverlays = useMemo(() => {
    if (!isDemoAccount) return overlays;
    const demoRows: ChartOverlayRow[] = demoBook.forSymbol.map((p) => ({
      id: p.id,
      side: p.side,
      volume: p.volume,
      entryPrice: p.entryPrice,
      stopLoss: p.stopLoss,
      takeProfit: p.takeProfit,
      profit: computeLivePnl(p, livePrice),
      openTime: p.openedAt,
      currentPrice: livePrice,
    }));
    const liveIds = new Set(overlays.map((o) => o.id));
    return [...overlays, ...demoRows.filter((d) => !liveIds.has(d.id))];
  }, [isDemoAccount, overlays, demoBook.forSymbol, livePrice]);

  const displayOverlays = useMemo(
    () =>
      baseOverlays.map((o) => {
        const draft = slTpDrafts[slTpDraftKeyForPosition(o.id)];
        if (!draft) return o;
        return {
          ...o,
          stopLoss: draft.stopLoss ?? o.stopLoss,
          takeProfit: draft.takeProfit ?? o.takeProfit,
        };
      }),
    [baseOverlays, slTpDrafts],
  );

  const displayPendingOrders = useMemo(() => {
    const base = isDemoAccount ? demoPending.forSymbol : pendingOrders;
    return base.map((o) => {
      const draft = slTpDrafts[slTpDraftKeyForOrder(o.id)];
      if (!draft) return o;
      return {
        ...o,
        openPrice: draft.openPrice ?? o.openPrice,
        stopLoss: draft.stopLoss ?? o.stopLoss,
        takeProfit: draft.takeProfit ?? o.takeProfit,
      };
    });
  }, [demoPending.forSymbol, isDemoAccount, pendingOrders, slTpDrafts]);

  useEffect(() => {
    setSlTpDrafts((prev) => {
      if (Object.keys(prev).length === 0) return prev;
      const next = { ...prev };
      let changed = false;
      const match = (a: number | null | undefined, b: number | null | undefined) => {
        if (a == null && b == null) return true;
        if (a == null || b == null) return false;
        return Math.abs(a - b) < 1e-9;
      };
      for (const key of Object.keys(prev)) {
        const draft = prev[key];
        if (!draft) continue;
        if (key.startsWith("pos:")) {
          const row = overlays.find((o) => o.id === key.slice(4));
          if (row && match(row.stopLoss, draft.stopLoss) && match(row.takeProfit, draft.takeProfit)) {
            delete next[key];
            changed = true;
          }
        } else if (key.startsWith("ord:")) {
          const row = pendingOrders.find((o) => o.id === key.slice(4));
          if (
            row &&
            match(row.stopLoss, draft.stopLoss) &&
            match(row.takeProfit, draft.takeProfit) &&
            match(row.openPrice, draft.openPrice ?? row.openPrice)
          ) {
            delete next[key];
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [overlays, pendingOrders]);

  const {
    status: liveStatus,
    transport: liveTransport,
    reason: liveReason,
    lastUpdateAt: liveLastUpdateAt,
    reconnectAttempt,
  } = useLiveChart({
    enabled: liveEnabled,
    accountId,
    displaySymbol: data.symbol,
    brokerSymbol: data.brokerSymbol,
    timeframeKey: data.timeframeKey,
    onTick,
    onCandleUpdate,
    onPositions,
    onOrders,
  });

  // Canonical chart runtime snapshot. Chat, Watchlist and Alerts read this
  // same Supabase row, so write it as soon as broker candles hydrate and then
  // keep it fresh while live data arrives.
  // HARDENED: added timeout to prevent UI hangs if snapshot writes fail.
  useEffect(() => {
    if (data.failure !== "ok" || !accountId || !data.brokerSymbol) return;
    const post = () => {
      const lastCandle = liveLastCandle ?? data.candles.at(-1) ?? null;
      const fresh =
        liveLastUpdateAt != null &&
        Date.now() - Date.parse(liveLastUpdateAt) < 30_000 &&
        (liveStatus === "connected" || liveStatus === "live_stream");
      const status =
        fresh
          ? "live"
          : sessionState.state !== "open"
            ? sessionState.state
            : liveStatus === "offline" || liveStatus === "failed"
              ? liveStatus
              : "degraded";
      
      // Fire-and-forget with timeout to prevent UI hangs
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3_000);
      
      fetch("/api/chart/snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({
          accountId,
          displaySymbol: data.symbol,
          brokerSymbol: data.brokerSymbol,
          timeframe: data.timeframeKey,
          lastPrice: livePrice,
          lastBid: liveBid,
          lastAsk: liveAsk,
          lastTickAt,
          lastCandleAt: lastCandle?.time ?? data.lastCandleTime,
          lastCandle,
          openPositionsCount: livePositionsCount,
          openPositions: overlays,
          status,
        }),
      })
        .catch(() => undefined)
        .finally(() => clearTimeout(timeoutId));
    };
    post();
    const t = setInterval(post, SNAPSHOT_INTERVAL_MS);
    return () => clearInterval(t);
  }, [
    data.failure,
    liveStatus,
    accountId,
    data.symbol,
    data.brokerSymbol,
    data.timeframeKey,
    data.candles,
    livePrice,
    liveBid,
    liveAsk,
    lastTickAt,
    data.lastCandleTime,
    liveLastCandle,
    liveLastUpdateAt,
    sessionState.state,
    livePositionsCount,
    overlays,
  ]);

  // Reset live state when navigation changes the underlying data.
  const lastResetKeyRef = useRef<string>("");
  useEffect(() => {
    const key = `${data.account?.brokerAccountId ?? "_"}|${data.brokerSymbol}|${data.timeframeKey}`;
    if (lastResetKeyRef.current === key) return;
    lastResetKeyRef.current = key;
    queueMicrotask(() => {
      setLivePrice(data.lastPrice);
      setLiveBid(data.lastBid);
      setLiveAsk(data.lastAsk);
      setOverlays(data.positionsOnSymbol);
      setLivePositionsCount(data.totalPositions);
      setPendingOrders(data.pendingOrdersOnSymbol);
      setLastTickAt(data.lastTickAt);
    });
  }, [
    data.account?.brokerAccountId,
    data.brokerSymbol,
    data.timeframeKey,
    data.lastPrice,
    data.lastBid,
    data.lastAsk,
    data.lastTickAt,
    data.positionsOnSymbol,
    data.pendingOrdersOnSymbol,
    data.totalPositions,
  ]);

  useEffect(() => {
    if (sessionState.state === "open") return;
    setLivePrice(closedCanonicalPrice);
    setLiveBid(data.lastBid);
    setLiveAsk(data.lastAsk);
    setLastTickAt(null);
    const last = data.candles.at(-1);
    setLiveLastCandle(last ? { ...last } : null);
  }, [closedCanonicalPrice, data.candles, data.lastBid, data.lastAsk, sessionState.state]);

  const freshestRuntimeAt = sessionState.state === "open" ? liveLastUpdateAt : lastTickAt;
  const liveAge = formatLiveAge(freshestRuntimeAt);
  const liveFresh =
    freshestRuntimeAt != null &&
    Date.now() - Date.parse(freshestRuntimeAt) < 30_000 &&
    (liveStatus === "connected" || liveStatus === "live_stream" || liveStatus === "delayed_polling");
  const statusPill = statusPillCopy(
    liveStatus,
    liveTransport,
    data.providerStatus,
    data.candles.length > 0,
    liveFresh,
    sessionState,
  );
  const transportBadge = chartTransportBadge(
    liveStatus,
    liveTransport,
    data.providerStatus,
    liveFresh,
  );
  const liveDetail = useMemo(() => {
    if (data.providerStatus === "demo") return "Demo stream";
    if (sessionState.state !== "open" && !liveFresh) return sessionState.reason;
    if ((liveStatus === "connected" || liveStatus === "live_stream") && liveFresh) {
      return liveAge ? `Updated ${liveAge}` : "AXE Live feed";
    }
    if (liveStatus === "connected" || liveStatus === "live_stream") {
      return data.candles.length > 0 ? "Waiting for first live tick" : "Opening AXE Live";
    }
    if (liveStatus === "delayed_polling") {
      return liveAge ? `Updated ${liveAge}` : "Broker feed delayed";
    }
    if (liveStatus === "reconnecting") {
      return reconnectAttempt > 0 ? `Recovering feed · attempt ${reconnectAttempt}` : "Recovering feed";
    }
    if (liveStatus === "stale") return liveAge ? `Last live tick ${liveAge}` : "Waiting for next broker tick";
    if (liveStatus === "offline") return liveAge ? `Cached from ${liveAge}` : "Cached broker candles";
    if (liveStatus === "connecting") return "Opening live feed";
    return data.candles.length > 0 ? "Cached candles" : "No live feed";
  }, [data.candles.length, data.providerStatus, liveAge, liveStatus, liveFresh, reconnectAttempt, sessionState]);
  const headerSeverity: "fresh" | "degraded" | "blocking" | "inactive" =
    data.failure !== "ok"
      ? "blocking"
      : liveFresh
        ? "fresh"
        : data.candles.length > 0 || sessionState.state !== "open"
          ? "degraded"
          : "inactive";
  const headerReason =
    headerSeverity === "fresh"
      ? "Fresh real broker tick received."
      : sessionState.state !== "open"
        ? sessionState.reason
        : data.failure !== "ok"
          ? failureCardCopy(data.failure)?.title ?? "Chart runtime is blocked."
          : liveDetail;

  const headerReasonWithTransport =
    headerSeverity === "fresh" && liveTransport !== "off"
      ? `${headerReason} · ${liveTransport === "ws" ? "WebSocket" : "SSE fallback"}`
      : headerReason;

  const goSymbol = useCallback(
    (sym: string) => {
      setRouteFallbackMessage(null);
      patchActiveSession({ symbol: sym, lastTab: "chart" });
      startRouteTransition(() => {
        router.push(buildHref(accountId, sym, data.timeframeKey));
      });
    },
    [router, accountId, data.timeframeKey, startRouteTransition],
  );
  const goTf = useCallback(
    (key: string) => {
      setPendingTfKey(key);
      setRouteFallbackMessage(null);
      patchActiveSession({ timeframe: key, lastTab: "chart" });
      startRouteTransition(() => {
        router.push(buildHref(accountId, data.symbol, key));
      });
    },
    [router, accountId, data.symbol, startRouteTransition],
  );

  const goAccount = useCallback(
    (newAccountId: string) => {
      if (newAccountId === accountId) return;
      setRouteFallbackMessage(null);
      const choice = data.accountChoices.find((a) => a.brokerAccountId === newAccountId);
      patchActiveSession({
        accountId: newAccountId,
        accountLabel: choice?.label ?? null,
        accountType: accountTypeFromBroker({
          label: choice?.label,
          mt5Server: choice?.mt5Server,
          connectionMethod: choice?.connectionMethod,
        }),
        lastTab: "chart",
      });
      void setActiveAccountAction(newAccountId);
      startRouteTransition(() => {
        router.push(buildHref(newAccountId, data.symbol, data.timeframeKey));
      });
    },
    [router, accountId, data.accountChoices, data.symbol, data.timeframeKey, startRouteTransition],
  );

  const lastPriceText = useMemo(
    () => formatBrokerPrice(data.brokerSymbol, livePrice),
    [data.brokerSymbol, livePrice],
  );
  // Bid en ask vallen terug op de middenprijs zolang de stroom alleen die
  // levert. Een leeg veld zou lezen als "geen verbinding", terwijl er wel
  // degelijk een koers is -- alleen niet per kant.
  const bidText = useMemo(
    () => formatBrokerPrice(data.brokerSymbol, liveBid ?? livePrice),
    [data.brokerSymbol, liveBid, livePrice],
  );
  const askText = useMemo(
    () => formatBrokerPrice(data.brokerSymbol, liveAsk ?? livePrice),
    [data.brokerSymbol, liveAsk, livePrice],
  );
  // Tegen de slotkoers van de vorige handelsdag, zoals MT5. Null zodra die
  // dag niet in de candles zit; zie lib/chart/dayChange.ts.
  const dayPct = useMemo(
    () => dagVeranderingPct(data.candles, livePrice),
    [data.candles, livePrice],
  );
  const dayText = useMemo(() => dagVeranderingTekst(dayPct), [dayPct]);
  const failureCopy = failureCardCopy(data.failure, {
    hasDemo: data.accountChoices.some((a) => a.connectionMethod === "demo_paper"),
    hasAlpaca: data.accountChoices.some((a) => a.connectionMethod === "cloud_alpaca"),
  });
  const accountLabel = data.account?.label ?? null;
  const activeIndicatorCount = useMemo(
    () =>
      [
        indicatorToolFlags.volume,
        indicatorToolFlags.ma,
        canFullIndicators && indicatorToolFlags.macd,
        canFullIndicators && indicatorToolFlags.bollinger,
        indicatorToolFlags.rsi,
        canFullIndicators && indicatorToolFlags.vwap,
        canFullIndicators && indicatorToolFlags.poc,
        canFullIndicators && activeToolFlags.structure,
        canFullIndicators && activeToolFlags.orderBlocks,
        canFullIndicators && activeToolFlags.fvg,
        canFullIndicators && activeToolFlags.ifvg,
        canFullIndicators && activeToolFlags.supplyDemand,
      ].filter(Boolean).length,
    [activeToolFlags, canFullIndicators, indicatorToolFlags],
  );

  // Drawing tools ─ tap-to-place workflow
  const startDrawing = useCallback((mode: Exclude<DrawingMode, null>) => {
    drawingPointsRef.current = [];
    setDrawingMode(mode);
    setDrawingHint(drawingStartHint(mode));
  }, []);

  const cancelDrawing = useCallback(() => {
    drawingPointsRef.current = [];
    setDrawingMode(null);
    setDrawingHint(null);
  }, []);

  const handlePointClick = useCallback(
    (pt: AnnotationPoint) => {
      if (!drawingMode) return;
      const needed = DRAWING_POINT_COUNT[drawingMode];
      const next = [...drawingPointsRef.current, pt];
      drawingPointsRef.current = next;
      if (next.length >= needed) {
        const annotation: ChartAnnotation = {
          id: newAnnotationId(),
          symbol: drawingSymbol,
          timeframe: drawingTf,
          type: drawingMode,
          points:
            drawingMode === "text" || drawingMode === "horizontal_level"
              ? [pt]
              : next.slice(-2),
          settings:
            drawingMode === "text"
              ? { text: "Note" }
              : drawingMode === "horizontal_level"
                ? { label: "Level" }
                : undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const list = appendAnnotation(drawingSymbol, drawingTf, annotation);
        setAnnotations(list);
        drawingPointsRef.current = [];
        setDrawingMode(null);
        setDrawingHint(null);
      } else {
        setDrawingHint(drawingNextHint(drawingMode));
      }
    },
    [drawingMode, drawingSymbol, drawingTf],
  );

  const updateAnnotation = useCallback(
    (updated: ChartAnnotation) => {
      setAnnotations((prev) => {
        const next = prev.map((a) => (a.id === updated.id ? updated : a));
        saveAnnotations(drawingSymbol, drawingTf, next);
        return next;
      });
    },
    [drawingSymbol, drawingTf],
  );

  const removeAnnotationById = useCallback(
    (id: string) => {
      const next = removeAnnotation(drawingSymbol, drawingTf, id);
      setAnnotations(next);
    },
    [drawingSymbol, drawingTf],
  );

  const clearAllDrawings = useCallback(() => {
    cancelDrawing();
    saveAnnotations(drawingSymbol, drawingTf, []);
    setAnnotations([]);
    setSnapshotMessage("Cleared all chart drawings.");
    setTimeout(() => setSnapshotMessage(null), 3000);
  }, [cancelDrawing, drawingSymbol, drawingTf]);

  const appendAndRenderAnnotation = useCallback(
    (annotation: ChartAnnotation): ChartAnnotation[] => {
      const list = appendAnnotation(drawingSymbol, drawingTf, annotation);
      setAnnotations(list);
      return list;
    },
    [drawingSymbol, drawingTf],
  );

  const applyLayerFlags = useCallback(
    (smc: Partial<Record<string, boolean>>, indicators: Partial<Record<string, boolean>>, enable = true) => {
      if (Object.keys(smc).length > 0) {
        setActiveToolFlags((prev) => {
          const next = { ...prev };
          for (const [key, value] of Object.entries(smc)) {
            next[key] = enable ? Boolean(value) : false;
          }
          try {
            savePref("axe.chart.smcFlags", JSON.stringify(next));
          } catch {
            /* localStorage may be blocked */
          }
          return next;
        });
      }
      if (Object.keys(indicators).length > 0) {
        setIndicatorToolFlags((prev) => {
          const next = { ...prev };
          for (const [key, value] of Object.entries(indicators)) {
            next[key] = enable ? Boolean(value) : false;
          }
          try {
            savePref("axe.chart.indicatorFlags", JSON.stringify(next));
          } catch {
            /* localStorage may be blocked */
          }
          return next;
        });
      }
    },
    [savePref],
  );

  const executeChartAction = useCallback(
    (command: ChartActionCommand): ChartActionResult => {
      const bus = new AxeChartActionBus({
        drawFibonacci: (cmd) => {
          const points = Array.isArray(cmd.payload.points) ? cmd.payload.points : [];
          const pointA = points[0] as AnnotationPoint | undefined;
          const pointB = points[1] as AnnotationPoint | undefined;

          if (!pointA || !pointB) {
            return {
              id: cmd.id,
              type: cmd.type,
              status: "failed",
              message: "AXE could not find two valid swing anchors for Fibonacci.",
            };
          }

          const now = new Date().toISOString();
          const payloadSettings =
            cmd.payload.settings && typeof cmd.payload.settings === "object"
              ? (cmd.payload.settings as Record<string, unknown>)
              : null;
          const annotation: ChartAnnotation = {
            id: cmd.id,
            accountId: cmd.accountId ?? null,
            symbol: cmd.symbol,
            timeframe: cmd.timeframe,
            type: "fib_retracement",
            points: [pointA, pointB],
            settings: {
              source: cmd.source,
              explanation: typeof cmd.payload.explanation === "string" ? cmd.payload.explanation : undefined,
              ...(payloadSettings ?? {}),
            },
            createdAt: now,
            updatedAt: now,
          };

          appendAndRenderAnnotation(annotation);
          return {
            id: cmd.id,
            type: cmd.type,
            status: "rendered",
            message: "AXE added Fibonacci to the chart. You can drag the anchors to adjust it.",
            annotation,
          };
        },
        drawTrendline: (cmd) => {
          const points = Array.isArray(cmd.payload.points) ? cmd.payload.points : [];
          if (points.length >= 2) {
            const now = new Date().toISOString();
            const payloadSettings =
              cmd.payload.settings && typeof cmd.payload.settings === "object"
                ? (cmd.payload.settings as Record<string, unknown>)
                : null;
            const annotation: ChartAnnotation = {
              id: cmd.id,
              accountId: cmd.accountId ?? null,
              symbol: cmd.symbol,
              timeframe: cmd.timeframe,
              type: "trendline",
              points: points.slice(0, 2) as AnnotationPoint[],
              settings: { source: cmd.source, ...(payloadSettings ?? {}) },
              createdAt: now,
              updatedAt: now,
            };
            appendAndRenderAnnotation(annotation);
            return {
              id: cmd.id,
              type: cmd.type,
              status: "rendered",
              message: "AXE added a trendline. You can drag the endpoints to adjust it.",
              annotation,
            };
          }

          startDrawing("trendline");
          return {
            id: cmd.id,
            type: cmd.type,
            status: "prepared",
            message: "Trendline tool ready. Tap two points on the chart.",
          };
        },
        markKeyLevel: (cmd) => {
          const price = Number(cmd.payload.price);
          if (!Number.isFinite(price)) {
            return {
              id: cmd.id,
              type: cmd.type,
              status: "prepared",
              message: "Key level action prepared. A price is required to render it.",
            };
          }

          const now = new Date().toISOString();
          const annotation: ChartAnnotation = {
            id: cmd.id,
            accountId: cmd.accountId ?? null,
            symbol: cmd.symbol,
            timeframe: cmd.timeframe,
            type: "horizontal_level",
            points: [{ time: Math.floor(Date.now() / 1000), price }],
            settings: { source: cmd.source, label: cmd.payload.label },
            createdAt: now,
            updatedAt: now,
          };
          appendAndRenderAnnotation(annotation);
          return {
            id: cmd.id,
            type: cmd.type,
            status: "rendered",
            message: "AXE marked the key level on the chart.",
            annotation,
          };
        },
        addIndicator: (cmd) => {
          const rawNames = Array.isArray(cmd.payload.indicators) ? cmd.payload.indicators : [];
          const names = rawNames.map((n) => String(n));
          const enable = cmd.payload.enable !== false;
          const { smc, indicators, unknown } = resolveIndicatorNames(names);
          if (smc.length === 0 && indicators.length === 0) {
            return {
              id: cmd.id,
              type: cmd.type,
              status: "failed",
              message:
                unknown.length > 0
                  ? `AXE could not map: ${unknown.join(", ")}`
                  : "No indicator layers specified.",
            };
          }
          const smcPatch: Record<string, boolean> = {};
          const indPatch: Record<string, boolean> = {};
          for (const key of smc) smcPatch[key] = true;
          for (const key of indicators) indPatch[key] = true;
          applyLayerFlags(smcPatch, indPatch, enable);
          return {
            id: cmd.id,
            type: cmd.type,
            status: "rendered",
            message: `AXE ${enable ? "enabled" : "disabled"}: ${describeResolvedLayers(smc, indicators)}.`,
          };
        },
        clearAiDrawings: (cmd) => {
          saveAnnotations(cmd.symbol, cmd.timeframe, []);
          setAnnotations([]);
          return {
            id: cmd.id,
            type: cmd.type,
            status: "rendered",
            message: "AXE cleared the chart drawings.",
            annotations: [],
          };
        },
      });

      const result = bus.dispatch(command);
      setSnapshotMessage(result.message);
      setTimeout(() => setSnapshotMessage(null), 4_000);
      return result;
    },
    [appendAndRenderAnnotation, applyLayerFlags, startDrawing],
  );

  const executeActionByType = useCallback(
    (type: ChartActionCommand["type"], source: "axe" | "user" = "axe"): ChartActionResult => {
      if (type === "draw_fibonacci") {
        try {
          // The "sd" frontend mode is geometrically identical to "swing"
          // with offset 0 — both anchor to the latest swing High / Low.
          // We translate it down to the swing builder so the backend
          // FibSourceMode stays at three values (auto / swing / pd) and
          // the annotation it emits keeps the existing settings.source
          // semantics. The picker remembers "sd" separately so the user
          // can flip between Swing and S/D without losing intent.
          const builderMode = fibMode === "sd" ? "swing" : fibMode;
          const builderSwingOffset =
            fibMode === "swing" ? fibSwingOffset : 0;
          const command = buildFibonacciActionFromCandles({
            id: newAnnotationId(),
            source,
            symbol: data.symbol,
            timeframe: data.timeframeKey,
            accountId: accountId ?? undefined,
            candles: data.candles,
            strength: 3,
            mode: builderMode,
            swingOffset: builderSwingOffset,
          });
          return executeChartAction(command);
        } catch {
          const failed: ChartActionResult = {
            id: newAnnotationId(),
            type,
            status: "failed",
            message: "AXE could not find a clean recent swing. Try a different timeframe.",
          };
          setSnapshotMessage(failed.message);
          setTimeout(() => setSnapshotMessage(null), 4_000);
          return failed;
        }
      }

      if (type === "draw_trendline") {
        try {
          // Draw BOTH upper (through swing highs) and lower (through
          // swing lows) trendlines so the chart shows the full channel.
          const commands = buildTrendlinePairFromCandles({
            idUpper: newAnnotationId(),
            idLower: newAnnotationId(),
            source,
            symbol: data.symbol,
            timeframe: data.timeframeKey,
            accountId: accountId ?? undefined,
            candles: data.candles,
            strength: 3,
          });
          let lastResult: ChartActionResult | undefined;
          for (const command of commands) {
            lastResult = executeChartAction(command);
          }
          return lastResult!;
        } catch {
          const failed: ChartActionResult = {
            id: newAnnotationId(),
            type,
            status: "failed",
            message: "AXE could not find a clean recent swing for a trendline.",
          };
          setSnapshotMessage(failed.message);
          setTimeout(() => setSnapshotMessage(null), 4_000);
          return failed;
        }
      }

      return executeChartAction({
        id: newAnnotationId(),
        type,
        source,
        symbol: data.symbol,
        timeframe: data.timeframeKey,
        accountId: accountId ?? undefined,
        payload: {},
      });
    },
    [accountId, data.candles, data.symbol, data.timeframeKey, executeChartAction, fibMode, fibSwingOffset],
  );

  // Rebuild auto-Fib whenever the user changes the source mode while a
  // Fib annotation is on the chart. Without this the picker would only
  // affect the *next* fib drawn — bad UX, since the user expects the
  // existing one to update immediately.
  const previousFibSourceRef = useRef<{ mode: FibMode; swingOffset: 0 | 1 | 2 | 3 }>({
    mode: fibMode,
    swingOffset: fibSwingOffset,
  });
  useEffect(() => {
    const previous = previousFibSourceRef.current;
    if (previous.mode === fibMode && previous.swingOffset === fibSwingOffset) return;
    previousFibSourceRef.current = { mode: fibMode, swingOffset: fibSwingOffset };
    const hasFib = annotations.some(
      (a) => a.type === "fib_retracement" && (a.settings as Record<string, unknown> | undefined)?.source === "user",
    );
    if (!hasFib) return;
    // Remove all user-source fib annotations, then redraw with the new
    // mode. We rely on `toggleAutoAnnotation` semantics — but call the
    // builder directly so we don't double-toggle.
    const fibs = annotations.filter((a) => a.type === "fib_retracement");
    let nextList = annotations;
    for (const ann of fibs) {
      nextList = removeAnnotation(drawingSymbol, drawingTf, ann.id);
    }
    setAnnotations(nextList);
    // Defer to the next tick so the remove settles before we draw the
    // replacement.
    setTimeout(() => {
      executeActionByType("draw_fibonacci", "user");
    }, 0);
  }, [fibMode, fibSwingOffset, annotations, drawingSymbol, drawingTf, executeActionByType]);

  // Tap the toolbar Fib/Trend button: if there's already an auto drawing of
  // that type on the chart, remove it (toggle off). Otherwise, draw a new one.
  // This matches the user's mental model: same button toggles the indicator
  // on/off, exactly like Vol/RSI/MA.
  const toggleAutoAnnotation = useCallback(
    (kind: "fib_retracement" | "trendline") => {
      const existing = annotations.filter((a) => a.type === kind);
      if (existing.length > 0) {
        let nextList = annotations;
        for (const ann of existing) {
          nextList = removeAnnotation(drawingSymbol, drawingTf, ann.id);
        }
        setAnnotations(nextList);
        trackChartPreference("chart_mode_disabled", {
          mode: kind === "fib_retracement" ? "auto_fib" : "auto_trend",
        });
        return;
      }
      executeActionByType(kind === "fib_retracement" ? "draw_fibonacci" : "draw_trendline", "user");
      trackChartPreference(kind === "fib_retracement" ? "chart_fib_drawn" : "chart_quick_action_used", {
        actionId: kind === "fib_retracement" ? "auto_fib" : "auto_trend",
        mode: kind === "fib_retracement" ? fibMode : "auto_trend",
      });
    },
    [annotations, drawingSymbol, drawingTf, executeActionByType, fibMode, trackChartPreference],
  );

  // Flip the existing fib so the 0% level switches between top and bottom.
  // Implementation: swap the two anchor points of every fib_retracement
  // annotation we have. The percentage labels are derived from `points[0]`
  // (= 0%) → `points[1]` (= 100%), so swapping flips the orientation in one
  // tap, exactly like MT5's "invert".
  const flipFibAnnotation = useCallback(() => {
    const fibs = annotations.filter((a) => a.type === "fib_retracement");
    if (fibs.length === 0) {
      executeActionByType("draw_fibonacci", "user");
      return;
    }
    const now = new Date().toISOString();
    setAnnotations((prev) => {
      const next = prev.map((a) => {
        if (a.type !== "fib_retracement" || a.points.length < 2) return a;
        return { ...a, points: [a.points[1], a.points[0]], updatedAt: now };
      });
      saveAnnotations(drawingSymbol, drawingTf, next);
      return next;
    });
  }, [annotations, drawingSymbol, drawingTf, executeActionByType]);

  useEffect(() => {
    if (!initialAction) return;
    if (annotationsLoadedKey !== `${drawingSymbol}|${drawingTf}`) return;
    if (data.failure !== "ok") return;

    const normalized = initialAction.toLowerCase();
    const supported = new Set([
      "draw_fibonacci",
      "draw_trendline",
      "clear_ai_drawings",
      "add_indicator",
      "mark_key_level",
    ]);
    if (!supported.has(normalized)) return;

    if (normalized === "add_indicator") {
      const params = new URLSearchParams(window.location.search);
      const layers = (params.get("layers") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      executeChartAction({
        id: newAnnotationId(),
        type: "add_indicator",
        source: "axe",
        symbol: data.symbol,
        timeframe: data.timeframeKey,
        accountId: accountId ?? undefined,
        payload: { indicators: layers, enable: true },
      });
    } else if (normalized === "mark_key_level") {
      const params = new URLSearchParams(window.location.search);
      const price = Number(params.get("price"));
      executeChartAction({
        id: newAnnotationId(),
        type: "mark_key_level",
        source: "axe",
        symbol: data.symbol,
        timeframe: data.timeframeKey,
        accountId: accountId ?? undefined,
        payload: {
          price,
          label: params.get("label") ?? undefined,
        },
      });
    } else {
      executeActionByType(normalized as ChartActionCommand["type"]);
    }

    const params = new URLSearchParams(window.location.search);
    params.delete("action");
    params.delete("layers");
    params.delete("price");
    params.delete("label");
    params.delete("queued");
    const next = params.toString();
    router.replace(next ? `/chart?${next}` : "/chart", { scroll: false });
  }, [
    accountId,
    annotationsLoadedKey,
    data.failure,
    data.symbol,
    data.timeframeKey,
    drawingSymbol,
    drawingTf,
    executeActionByType,
    executeChartAction,
    initialAction,
    router,
  ]);

  useEffect(() => {
    if (annotationsLoadedKey !== `${drawingSymbol}|${drawingTf}`) return;
    if (data.failure !== "ok") return;

    const runQueued = async () => {
      const local = consumeLocalChartActions(data.symbol, data.timeframeKey);
      for (const item of local) {
        if (item.type === "add_indicator" || item.type === "mark_key_level") {
          executeChartAction({
            id: item.id,
            type: item.type,
            source: "axe",
            symbol: item.symbol,
            timeframe: item.timeframe,
            accountId: item.accountId ?? accountId ?? undefined,
            payload: item.payload ?? {},
          });
        } else {
          executeActionByType(item.type, "axe");
        }
      }

      try {
        const qs = new URLSearchParams({
          symbol: data.symbol,
          tf: data.timeframeKey,
        });
        const res = await fetch(`/api/chart/pending-actions?${qs.toString()}`, {
          credentials: "include",
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          actions?: Array<{
            id: string;
            action_type: ChartActionCommand["type"];
            payload: Record<string, unknown>;
          }>;
        };
        for (const action of json.actions ?? []) {
          if (
            action.action_type === "draw_fibonacci" ||
            action.action_type === "draw_trendline" ||
            action.action_type === "clear_ai_drawings"
          ) {
            executeActionByType(action.action_type, "axe");
          } else {
            executeChartAction({
              id: action.id,
              type: action.action_type,
              source: "axe",
              symbol: data.symbol,
              timeframe: data.timeframeKey,
              accountId: accountId ?? undefined,
              payload: action.payload ?? {},
            });
          }
          await fetch("/api/chart/pending-actions", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ id: action.id }),
          });
        }
      } catch {
        /* network may be unavailable */
      }
    };

    void runQueued();
  }, [
    accountId,
    annotationsLoadedKey,
    data.failure,
    data.symbol,
    data.timeframeKey,
    drawingSymbol,
    drawingTf,
    executeActionByType,
    executeChartAction,
  ]);

  const saveSnapshotToVault = useCallback(async () => {
    setSnapshotMessage("Saving snapshot…");
    try {
      const res = await fetch("/api/chart/snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          accountId,
          displaySymbol: data.symbol,
          brokerSymbol: data.brokerSymbol,
          timeframe: data.timeframeKey,
          lastPrice: livePrice,
          lastBid: liveBid,
          lastAsk: liveAsk,
          lastTickAt,
          lastCandleAt: data.lastCandleTime,
          openPositionsCount: livePositionsCount,
          openPositions: overlays,
          status: liveStatus,
        }),
      });
      if (res.ok) {
        setSnapshotMessage("Saved to audit snapshot.");
      } else {
        setSnapshotMessage("Could not save snapshot (run migration?).");
      }
    } catch {
      setSnapshotMessage("Snapshot failed.");
    } finally {
      setTimeout(() => setSnapshotMessage(null), 4_000);
    }
  }, [accountId, data, livePrice, liveBid, liveAsk, lastTickAt, livePositionsCount, overlays, liveStatus]);

  const resetChartView = useCallback(() => {
    const nextIndex = (scaleModeIndex + 1) % CHART_SCALE_MODES.length;
    setScaleModeIndex(nextIndex);
    canvasRef.current?.setViewportPreset(nextIndex);
    setSnapshotMessage(CHART_SCALE_MODES[nextIndex].label);
    setTimeout(() => setSnapshotMessage(null), 2_500);
  }, [scaleModeIndex]);

  const toggleToolFlag = useCallback((id: string) => {
    if (!canFullIndicators) {
      setTradeToast({
        kind: "info",
        title: "Pro indicator",
        body: "SMC overlays (FVG, OB, structure…) require Pro. Upgrade for the full indicator suite.",
      });
      return;
    }
    setActiveToolFlags((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      trackChartPreference(next[id] ? "chart_mode_enabled" : "chart_mode_disabled", { mode: id });
      try {
        savePref("axe.chart.smcFlags", JSON.stringify(next));
      } catch {
        /* localStorage may be blocked */
      }
      return next;
    });
  }, [canFullIndicators, savePref, trackChartPreference]);

  const toggleIndicatorFlag = useCallback((id: string) => {
    if (!canFullIndicators && PRO_ONLY_INDICATORS.has(id)) {
      setTradeToast({
        kind: "info",
        title: "Pro indicator",
        body: `${id.toUpperCase()} is part of the full indicator suite — upgrade to Pro to unlock.`,
      });
      return;
    }
    setIndicatorToolFlags((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      trackChartPreference(next[id] ? "chart_indicator_enabled" : "chart_indicator_disabled", { indicator: id });
      try {
        savePref("axe.chart.indicatorFlags", JSON.stringify(next));
      } catch {
        /* localStorage may be blocked */
      }
      return next;
    });
  }, [canFullIndicators, savePref, trackChartPreference]);

  const toolbarSections: AxeToolbarSection[] = useMemo(() => {
    return [
      {
        id: "ask-axe",
        title: "Ask AXE",
        items: [
          {
            id: "ask-chart",
            label: "Ask AXE about this chart",
            description: `${data.symbol} · ${tfLabel} structure & key levels`,
            icon: <MessageSquare className="h-3.5 w-3.5" />,
            href: chatQ(
              `[AXE · chart ${data.symbol} ${tfLabel}]\nExplain structure, key levels and what matters next on my broker chart. Reference my open ${data.symbol} positions if any.`,
            ),
          },
          {
            id: "risk-check",
            label: "Risk check open positions",
            description: "RR, SL/TP distance, what needs attention now",
            icon: <ClipboardList className="h-3.5 w-3.5" />,
            href: chatQ(
              `[AXE · risk]\nRisk-check my open MT5 positions${overlays.length ? ` on ${data.symbol}` : ""} — distance to SL/TP, RR and what needs attention.`,
            ),
          },
          {
            id: "trade-plan",
            label: "Prepare trade plan (intent)",
            description: "Bias, entries, invalidation — execution disabled",
            icon: <Sparkles className="h-3.5 w-3.5" />,
            href: chatQ(
              `[AXE · plan]\nDraft a trade plan (intent only — execution disabled) for ${data.symbol} on ${tfLabel}: bias, entry zone, invalidation, take-profit, conviction and what evidence I want before pulling the trigger.`,
            ),
          },
        ],
      },
      {
        id: "actions",
        title: "Actions",
        items: [
          {
            id: "journal",
            label: "Journal this setup",
            description: "Last close on this symbol — one tap",
            icon: <BookOpen className="h-3.5 w-3.5" />,
            onSelect: () =>
              openQuickJournal({
                accountId: accountId ?? undefined,
                symbol: data.symbol,
              }),
          },
          {
            id: "snapshot",
            label: "Save chart snapshot",
            description: "Audit table snapshot for later review",
            icon: <Save className="h-3.5 w-3.5" />,
            onSelect: () => void saveSnapshotToVault(),
          },
        ],
      },
      {
        id: "context",
        title: "Context",
        items: [
          {
            id: "open-account",
            label: accountLabel ? `Open ${accountLabel}` : "Open active account",
            icon: <Landmark className="h-3.5 w-3.5" />,
            href: "/accounts",
          },
        ],
      },
    ];
  }, [
    data.symbol,
    tfLabel,
    overlays.length,
    accountLabel,
    accountId,
    openQuickJournal,
    saveSnapshotToVault,
  ]);

  // Mobile top bar: menu left, the four chart shortcuts (Depth, News,
  // Indicators, Settings) sit in the center, AXE context/logo action
  // stays on the right. Order Book + News slide out from the left edge
  // so the trader can glance at depth or headlines without ever leaving
  // the chart screen.
  const { setCenter, setRight } = useAppTopBar();
  useEffect(() => {
    if (isFullscreen || isTabletLayout) {
      setCenter(null);
      setRight(null);
      return () => {
        setCenter(null);
        setRight(null);
      };
    }

    const favoritesChip =
      workflowRuntime && favoriteWorkflowIds.length > 0 ? (
        <ChartWorkflowFavorites
          favoriteIds={favoriteWorkflowIds}
          runtime={workflowRuntime}
        />
      ) : null;
    const indicatorsChip = (
      <button
        type="button"
        onClick={() => setIndicatorCardOpen((v) => !v)}
        className={`relative inline-flex h-8 w-8 items-center justify-center rounded-md border bg-black/78 text-white/85 shadow-[0_4px_14px_rgba(0,0,0,0.4)] backdrop-blur active:scale-[0.97] ${
          indicatorCardOpen ? "border-cyan-300/35 bg-cyan-400/12 text-cyan-100" : "border-white/[0.10]"
        }`}
        aria-label="Indicators card"
        title="Indicators"
        aria-pressed={indicatorCardOpen}
      >
        <BarChart3 className="h-3.5 w-3.5" />
        {activeIndicatorCount > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full border border-black/50 bg-cyan-300 px-0.5 text-[8px] font-black leading-none text-black">
            {activeIndicatorCount}
          </span>
        ) : null}
      </button>
    );
    const trailingChips = (
      <div className="flex items-center gap-1">
        {indicatorsChip}
        {favoritesChip}
      </div>
    );

    setCenter(
      <div className="flex items-center justify-center gap-1">
        <ChartThemeTogglerButton
          themeKey={chartThemeKey}
          tone={chartTheme.isDark ? "dark" : "light"}
          variant="toolbar"
          size="toolbar"
          direction="ttb"
          onThemeChange={handleChartThemeChange}
        />
        <ChartQuickActions
          orderBookOpen={orderBookOpen}
          newsOpen={newsOpen}
          oneClickVisible={oneClickVisible}
          executionMode={executionMode}
          pendingOrderVisible={pendingOrderVisible}
          onDepth={() => (orderBookOpen ? setOrderBookOpen(false) : openOrderBook())}
          onNews={() => (newsOpen ? setNewsOpen(false) : openNews())}
          onOneClick={toggleOneClickTrade}
          onPending={togglePendingTrade}
          trailing={trailingChips}
        />
      </div>,
    );
    setRight(
      <AxeContextToolbar title="Chart" subtitle={`${data.symbol} · ${tfLabel}`} sections={toolbarSections} />,
    );
    return () => {
      setCenter(null);
      setRight(null);
    };
  }, [
    setCenter,
    setRight,
    setToolRailOpen,
    resetChartView,
    data.symbol,
    tfLabel,
    toolbarSections,
    favoriteWorkflowIds,
    workflowRuntime,
    indicatorCardOpen,
    activeIndicatorCount,
    orderBookOpen,
    newsOpen,
    openOrderBook,
    openNews,
    oneClickVisible,
    executionMode,
    pendingOrderVisible,
    toggleOneClickTrade,
    togglePendingTrade,
    isFullscreen,
    isTabletLayout,
    chartThemeKey,
    chartTheme.isDark,
    handleChartThemeChange,
  ]);

  const landscapeLayoutInsetBottom = isFullscreen ? 40 : 0;
  // Gemeten in plaats van geraden. Hier stond 3.35rem plus de veilige zone --
  // een hoogte die niet meebeweegt zodra de handelsbalk uitklapt of er een
  // balk bij komt. De dock weet wat er werkelijk staat.
  const tabletExecPad =
    oneClickVisible && isTabletLayout && !isFullscreen
      ? "var(--tos-chart-dock, 0px)"
      : undefined;
  const { dismiss: dismissChartNotice, isDismissed: isChartNoticeDismissed } = useChartDismissedNotices();
  // Meldingen zweven net boven de stapel, wat die ook is.
  const chartNoticeBottom = "calc(var(--tos-chart-dock, 0px) + 0.75rem)";

  const chartNotices = useMemo(() => {
    const items: { key: string; tone: "muted" | "amber"; content: React.ReactNode }[] = [];
    if (routeFallbackMessage) {
      items.push({ key: `route:${routeFallbackMessage}`, tone: "amber", content: routeFallbackMessage });
    }
    if ((liveStatus === "stale" || liveStatus === "offline") && data.candles.length > 0) {
      items.push({
        key: `live:${liveStatus}:${liveAge ?? ""}`,
        tone: "muted",
        content: (
          <>
            <p className="font-semibold text-tos-text/90">
              {liveStatus === "offline" ? "Using cached broker chart" : "Recovering live broker feed"}
            </p>
            <p className="mt-0.5">
              Showing the last stable broker candles
              {liveAge ? ` from ${liveAge}` : ""}.{" "}
              {liveReason ?? "AXE is keeping the chart responsive while the realtime path reconnects."}
              {reconnectAttempt > 0 ? ` Attempt ${reconnectAttempt}.` : ""}
            </p>
          </>
        ),
      });
    }
    if (data.hint && !failureCopy && liveStatus !== "stale" && liveStatus !== "offline") {
      items.push({ key: `hint:${data.hint}`, tone: "muted", content: data.hint });
    }
    return items;
  }, [
    data.candles.length,
    data.hint,
    failureCopy,
    liveAge,
    liveReason,
    liveStatus,
    reconnectAttempt,
    routeFallbackMessage,
  ]);

  /**
   * SL of TP op ALLE open posities van dit symbool.
   *
   * Zet per positie een CONCEPT en laat de bestaande bevestigingsbalk het
   * afmaken -- dezelfde weg als wanneer je één lijn versleept. Een knop die
   * drie stops ineens verzet zonder te vragen is één misklik van een
   * onbedoelde uitstap af, en dat mag een balk die je met je duim raakt nooit
   * kunnen.
   *
   * Posities zonder instapprijs slaan we over: daar valt niets vanaf te
   * rekenen, en een verzonnen prijs is erger dan geen knop.
   */
  const zetOpAlles = useCallback((procent: number, soort: "sl" | "tp") => {
    let gezet = 0;
    for (const o of overlays) {
      const entry = o.entryPrice;
      if (entry == null || !Number.isFinite(entry)) continue;
      const prijs = prijsOpAfstand(entry, procent, o.side, soort);
      if (prijs == null) continue;
      const key = slTpDraftKeyForPosition(o.id);
      setSlTpDrafts((prev) => ({
        ...prev,
        [key]: {
          stopLoss: soort === "sl" ? prijs : (prev[key]?.stopLoss ?? o.stopLoss ?? null),
          takeProfit: soort === "tp" ? prijs : (prev[key]?.takeProfit ?? o.takeProfit ?? null),
          openPrice: prev[key]?.openPrice ?? null,
        },
      }));
      gezet += 1;
    }
    if (gezet === 0) return;
    // De bevestiging hoort in beeld te komen, anders staat er een concept dat
    // niemand ziet en denk je dat er niets gebeurd is.
    setOneClickVisible(true);
    vibrate("light");
  }, [overlays, setSlTpDrafts, setOneClickVisible, vibrate]);

  return (
    <div
      ref={chartFrameRef}
      className={`${chartTheme.isDark ? "tos-ambient-glow" : ""} relative flex min-h-0 min-w-0 w-full max-w-full flex-col overflow-hidden overscroll-none ${
        isFullscreen
          ? "chart-immersive-shell fixed inset-0 z-[9999]"
          : "flex-1"
      }`}
      style={
        isFullscreen
          ? {
              paddingTop: "env(safe-area-inset-top, 0px)",
              paddingLeft: "env(safe-area-inset-left, 0px)",
              paddingRight: "env(safe-area-inset-right, 0px)",
              height: "100dvh",
              maxHeight: "100dvh",
              boxSizing: "border-box",
              background: "#000",
            }
          : tabletExecPad
            ? { paddingBottom: tabletExecPad }
            : undefined
      }
    >
      <div
        className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
          isFullscreen ? "chart-immersive-main" : ""
        }`}
      >
      <LiveStatusReporter
        liveCount={headerSeverity === "fresh" ? 1 : 0}
        totalCount={1}
        freshestAgeSec={liveFresh && freshestRuntimeAt ? Math.max(0, Math.round((Date.now() - Date.parse(freshestRuntimeAt)) / 1000)) : null}
        label={`Chart · ${data.symbol}`}
        allLiveOverride={headerSeverity === "fresh" ? true : headerSeverity === "inactive" ? null : false}
        severity={headerSeverity}
        reason={headerReasonWithTransport}
      />
      {/* Desktop-only inline top row — mobile uses the global top bar slots above */}
      <div className="tos-shell-desktop-only hidden grid-cols-[auto_1fr_auto] items-center gap-2 border-b border-white/[0.04] py-2">
        <div className="flex shrink-0 items-baseline gap-1.5">
          <span className="font-mono text-sm font-semibold uppercase tracking-wider text-tos-text">
            {data.symbol}
          </span>
          <span className="rounded-full border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-tos-muted">
            {tfLabel}
          </span>
        </div>
        <span
          className={`mx-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${statusPill.className}`}
          title={liveReason ?? liveDetail}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${statusPill.dot}`} aria-hidden />
          {statusPill.label}
          <span className="hidden border-l border-current/20 pl-1.5 font-normal normal-case tracking-normal opacity-80 lg:inline">
            {liveDetail}
          </span>
        </span>
        <div className="flex justify-end">
          <AxeContextToolbar
            title="Chart"
            subtitle={`${data.symbol} · ${tfLabel}`}
            sections={toolbarSections}
          />
        </div>
      </div>

      {/* Drawing mode hint */}
      {drawingHint ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[11px] text-white/90">
          <span>
            Drawing: <span className="font-semibold">{drawingHint}</span>
          </span>
          <button
            type="button"
            onClick={cancelDrawing}
            className="rounded-lg border border-white/12 bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-tos-muted hover:bg-white/[0.1]"
          >
            Cancel
          </button>
        </div>
      ) : null}

      {biasLayout.stacked ? (
        <ChartBiasPane
          accountId={accountId}
          brokerSymbol={data.brokerSymbol}
          executionKey={data.timeframeKey}
          height={biasLayout.biasHeight}
          background={chartTheme.background}
          isDark={chartTheme.isDark}
        />
      ) : null}

      {/* Chart frame — flat, edge-attached trading canvas */}
      <div
        className={`relative mx-0 mt-0 min-h-0 flex-1 overflow-hidden select-none md:min-h-[420px] md:rounded-none ${
          chartTheme.isDark ? "border-t border-white/[0.08]" : ""
        }`}
        style={{
          background: chartTheme.background,
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          viewTransitionName: CHART_THEME_VIEW_TRANSITION,
        }}
      >
        <ChartCanvas
          ref={canvasRef}
          candles={data.candles}
          overlays={displayOverlays}
          pendingOrders={displayPendingOrders}
          symbol={data.brokerSymbol}
          annotations={annotations}
          drawingMode={drawingMode}
          navigationLocked={false}
          onPointClick={handlePointClick}
          themeKey={chartThemeKey}
          gridStyle={chartGridStyle}
          layoutInsetTop={isFullscreen ? 92 : 0}
          layoutInsetBottom={landscapeLayoutInsetBottom}
          compactLayout={isFullscreen}
        />

        {/* Left-side position labels (entry / SL / TP) — drag SL/TP to modify */}
        <PositionLabelsOverlay
          canvasRef={canvasRef}
          overlays={displayOverlays}
          pendingOrders={displayPendingOrders}
          symbol={data.brokerSymbol}
          brokerAccountId={data.account?.brokerAccountId}
          liveTradingEnabled={liveTrading.enabled || isAlpacaAccount}
          isDemoAccount={isDemoAccount}
          isAlpacaAccount={isAlpacaAccount}
          instantSlTpModify={slTpModifyPref.enabled}
          slTpDrafts={slTpDrafts}
          confirmDraftSignal={confirmSlTpSignal}
          preferredConfirmKey={activeSlTpDraftKey}
          useExecutionBarConfirm
          onSlTpDraftChange={(input) => {
            setSlTpDrafts((prev) => ({
              ...prev,
              [input.key]: {
                stopLoss: input.stopLoss,
                takeProfit: input.takeProfit,
                openPrice: input.openPrice,
              },
            }));
            setActiveSlTpDraftKey(input.key);
            if (!slTpModifyPref.enabled) {
              setOneClickVisible(true);
            }
          }}
          onSlTpDraftClear={(key) => {
            setSlTpDrafts((prev) => {
              if (!prev[key]) return prev;
              const next = { ...prev };
              delete next[key];
              return next;
            });
            setActiveSlTpDraftKey((prev) => (prev === key ? null : prev));
          }}
          onDemoModify={({ positionId, stopLoss, takeProfit }) => {
            demoBook.modify(positionId, { stopLoss, takeProfit });
          }}
          onDemoOrderModify={({ orderId, openPrice, stopLoss, takeProfit }) => {
            demoPending.modify(orderId, { openPrice, stopLoss, takeProfit });
          }}
          onModifyFeedback={(result) => {
            setTradeToast({
              kind: result.ok ? "live" : "error",
              title: result.ok ? "Order updated" : "Modify failed",
              body: result.message,
            });
          }}
          isDark={chartTheme.isDark}
        />

        <ChartIndicatorLayer
          candles={liveCandles}
          canvasRef={canvasRef}
          brokerTimezone={data.account?.brokerTimezone ?? null}
          isDark={chartTheme.isDark}
          futureProjectionX={futureProjectionX}
          orderBlockCount={orderBlockCount}
          inverseFvgCount={inverseFvgCount}
          fvgCount={fvgCount}
          projectionCount={projectionCount}
          maPeriod={maPeriod}
          maType={maType}
          active={{
            ma: indicatorToolFlags.ma,
            bollinger: canFullIndicators && indicatorToolFlags.bollinger,
            vwap: canFullIndicators && indicatorToolFlags.vwap,
            poc: canFullIndicators && indicatorToolFlags.poc,
            structure: canFullIndicators && activeToolFlags.structure,
            orderBlocks: canFullIndicators && activeToolFlags.orderBlocks,
            fvg: canFullIndicators && activeToolFlags.fvg,
            ifvg: canFullIndicators && activeToolFlags.ifvg,
            pdh: activeToolFlags.pdh,
            pdl: activeToolFlags.pdl,
            pdq: activeToolFlags.pdq,
            sessionOpen: activeToolFlags.sessionOpen,
            swingPoints: activeToolFlags.swingPoints,
            supplyDemand: canFullIndicators && activeToolFlags.supplyDemand,
            sweeps: canFullIndicators && activeToolFlags.sweeps,
            equalHL: canFullIndicators && activeToolFlags.equalHL,
            premiumDiscount: canFullIndicators && activeToolFlags.premiumDiscount,
            pwhl: activeToolFlags.pwhl,
            pmhl: activeToolFlags.pmhl,
            midnightOpen: activeToolFlags.midnightOpen,
            sessions: activeToolFlags.sessions,
            killzones: activeToolFlags.killzones,
            openingGaps: activeToolFlags.openingGaps,
            vwapBands: canFullIndicators && activeToolFlags.vwapBands,
            rsiDivergence: canFullIndicators && activeToolFlags.rsiDivergence,
            macdDivergence: canFullIndicators && activeToolFlags.macdDivergence,
            candlePatterns: canFullIndicators && activeToolFlags.candlePatterns,
            chartPatterns: canFullIndicators && activeToolFlags.chartPatterns,
            autoTrendlines: canFullIndicators && activeToolFlags.autoTrendlines,
            trendlineBreaks: canFullIndicators && activeToolFlags.trendlineBreaks,
            ictMacros: activeToolFlags.ictMacros,
          }}
          bottomAxisHeight={isFullscreen ? 40 : 34}
        />

        {/* Draggable future-projection vertical cursor — anchors how far
            the iFVG/FVG/OB/Fib extensions reach to the right of the last
            candle. Hidden until the user toggles it on; remembers offset
            per (symbol, timeframe). */}
        <FutureProjectionCursor
          canvasRef={canvasRef}
          recentCandleTimes={recentCandleTimes}
          storageKey={futureCursorStorageKey}
          enabled={futureCursorEnabled}
          onChange={setFutureProjectionX}
        />

        {pendingOrderVisible && executionMode === "pending" ? (
          <>
            <TradePlanLine
              canvasRef={canvasRef}
              price={pendingOrderPrice}
              label={`${orderTypeLabel(pendingOrderType)} ${tradeVolume}`}
              color={pendingOrderSide === "buy" ? chartTheme.orderBuy : chartTheme.orderSell}
              digits={priceDigitsForSymbol(data.brokerSymbol)}
              symbol={data.brokerSymbol}
              onChange={handlePendingEntryPriceChange}
              onDragStart={() => vibrate("light")}
              onDragEnd={() => vibrate("light")}
            />
            <TradePlanLine
              canvasRef={canvasRef}
              price={pendingStopLossPrice}
              label="SL"
              color="#E13947"
              digits={priceDigitsForSymbol(data.brokerSymbol)}
              symbol={data.brokerSymbol}
              onChange={setPendingStopLossPrice}
              dashed
              tapToArm
              entryPrice={pendingOrderPrice}
              volume={tradeVolume}
              side={pendingOrderSide}
              onDragStart={() => vibrate("light")}
              onDragEnd={() => { vibrate("light"); playSound("tap"); }}
            />
            <TradePlanLine
              canvasRef={canvasRef}
              price={pendingTakeProfitPrice}
              label="TP"
              color="#1F9C7B"
              digits={priceDigitsForSymbol(data.brokerSymbol)}
              symbol={data.brokerSymbol}
              onChange={setPendingTakeProfitPrice}
              dashed
              tapToArm
              entryPrice={pendingOrderPrice}
              volume={tradeVolume}
              side={pendingOrderSide}
              onDragStart={() => vibrate("light")}
              onDragEnd={() => { vibrate("light"); playSound("tap"); }}
            />
            {/* Small cancel button — actions live in bottom bar now */}
            <button
              type="button"
              onClick={() => {
                setPendingOrderVisible(false);
                setExecutionMode("market");
              }}
              className="absolute right-3 top-12 z-30 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/82 text-[12px] text-white/70 shadow-[0_4px_12px_rgba(0,0,0,0.45)] backdrop-blur"
              aria-label="Cancel pending order"
            >
              ✕
            </button>
          </>
        ) : null}

        {/* Tablet — compact toolbar: left meta, centered depth/news | squawk | exec, right account */}
        <div
          className={`tos-chart-tablet-header absolute left-0 right-0 top-0 z-30 hidden grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 py-1.5 ${
            chartTheme.isDark
              ? "border-b border-white/[0.06] bg-black/72 backdrop-blur-lg"
              : "border-b border-black/[0.08] bg-[#0c0c0e]/97"
          }`}
        >
          <div className="flex min-w-0 items-center justify-self-start gap-1">
            <div className="relative">
              <select
                value={data.symbol}
                onChange={(e) => goSymbol(e.target.value)}
                className="max-w-[6.5rem] appearance-none rounded-lg border border-white/[0.10] bg-white/[0.05] px-2 py-0.5 pr-5 font-mono text-[11px] font-bold uppercase text-cyan-400 outline-none"
                aria-label="Symbol"
              >
                {data.symbolOptions.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-cyan-400/60" />
            </div>
            <div className="relative">
              <select
                value={pendingTfKey ?? data.timeframeKey}
                onChange={(e) => goTf(e.target.value)}
                className="appearance-none rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 pr-5 font-mono text-[11px] font-semibold uppercase text-white/80 outline-none"
                aria-label="Timeframe"
              >
                {CHART_TF_OPTIONS.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-white/40" />
            </div>
            {transportBadge ? (
              <span
                className={`shrink-0 rounded border px-1 py-0.5 font-mono text-[7px] font-bold uppercase ${transportBadge.className}`}
                title={transportBadge.title}
              >
                {transportBadge.label}
              </span>
            ) : null}
            <span className="font-mono text-[11px] font-medium text-white/85">{lastPriceText}</span>
          </div>
          <div className="flex items-center justify-center gap-1 justify-self-center px-1">
            <ChartThemeTogglerButton
              themeKey={chartThemeKey}
              tone={chartTheme.isDark ? "dark" : "light"}
              variant="toolbar"
              size="toolbar"
              direction="ttb"
              onThemeChange={handleChartThemeChange}
            />
            <ChartQuickActions
              variant="tablet"
              orderBookOpen={orderBookOpen}
              newsOpen={newsOpen}
              oneClickVisible={oneClickVisible}
              executionMode={executionMode}
              pendingOrderVisible={pendingOrderVisible}
              onDepth={() => (orderBookOpen ? setOrderBookOpen(false) : openOrderBook())}
              onNews={() => (newsOpen ? setNewsOpen(false) : openNews())}
              onOneClick={toggleOneClickTrade}
              onPending={togglePendingTrade}
              trailing={
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIndicatorCardOpen((v) => !v)}
                    className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-black/78 text-white/85 shadow-[0_4px_14px_rgba(0,0,0,0.4)] backdrop-blur active:scale-[0.97] ${
                      indicatorCardOpen ? "border-cyan-300/35 bg-cyan-400/12 text-cyan-100" : "border-white/[0.10]"
                    }`}
                    aria-label="Indicators card"
                    title="Indicators"
                    aria-pressed={indicatorCardOpen}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    {activeIndicatorCount > 0 ? (
                      <span className="absolute -right-1 -top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full border border-black/50 bg-cyan-300 px-0.5 text-[8px] font-black leading-none text-black">
                        {activeIndicatorCount}
                      </span>
                    ) : null}
                  </button>
                  {workflowRuntime && favoriteWorkflowIds.length > 0 ? (
                    <ChartWorkflowFavorites
                      favoriteIds={favoriteWorkflowIds}
                      runtime={workflowRuntime}
                      compact
                    />
                  ) : null}
                </div>
              }
            />
          </div>
          {data.accountChoices.length > 0 ? (
            <div className="relative min-w-0 max-w-[9rem] shrink-0 justify-self-end">
              <select
                value={accountId ?? ""}
                onChange={(e) => goAccount(e.target.value)}
                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                aria-label="Account"
              >
                {data.accountChoices.map((a) => (
                  <option key={a.brokerAccountId} value={a.brokerAccountId}>{a.label}</option>
                ))}
              </select>
              <div
                className="pointer-events-none flex min-w-0 items-center rounded-lg border border-emerald-400/25 bg-emerald-400/[0.10] px-2 py-0.5 pr-5"
                aria-hidden
              >
                <span className="block min-w-0 truncate text-[9px] font-semibold text-emerald-100/90">
                  {data.accountChoices.find((a) => a.brokerAccountId === accountId)?.label
                    ?? accountLabel
                    ?? "Account"}
                </span>
              </div>
              <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-emerald-200/65" />
            </div>
          ) : (
            <div aria-hidden className="justify-self-end" />
          )}
        </div>

        {/* Phone — two-row toolbar (unchanged layout) */}
        <div
          className={`tos-chart-phone-header absolute left-0 right-0 top-0 z-30 border-b px-2.5 py-1.5 ${
            chartTheme.isDark
              ? "border-white/[0.06] bg-black/72 backdrop-blur-lg"
              : "border-black/[0.08] bg-[#0c0c0e]/97"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
              <div className="relative">
                <select
                  value={data.symbol}
                  onChange={(e) => goSymbol(e.target.value)}
                  className="min-w-0 max-w-[5.5rem] appearance-none rounded-lg border border-white/[0.10] bg-white/[0.05] px-2 py-0.5 pr-5 font-mono text-[12px] font-bold uppercase tracking-tight text-cyan-400 outline-none transition-colors hover:bg-white/[0.08] sm:max-w-[7.5rem]"
                  aria-label="Symbol"
                >
                  {data.symbolOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-cyan-400/60" />
              </div>
              <div className="relative">
                <select
                  value={pendingTfKey ?? data.timeframeKey}
                  onChange={(e) => goTf(e.target.value)}
                  className="appearance-none rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 pr-5 font-mono text-[12px] font-semibold uppercase text-white/80 outline-none transition-colors hover:bg-white/[0.07]"
                  aria-label="Timeframe"
                >
                  {CHART_TF_OPTIONS.map((t) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-white/40" />
              </div>
              {transportBadge ? (
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-[0.12em] ${transportBadge.className}`}
                  title={transportBadge.title}
                >
                  {transportBadge.label}
                </span>
              ) : null}
              {/* Naast de badge, op dezelfde regel als het paar en de
                  tijdsframe. Hieronder stond een tweede regel met het symbool
                  nóg een keer plus de middenprijs; die is weg, en dat scheelt
                  een hele regel chartruimte. */}
              <ChartQuoteStrip
                bid={liveBid ?? livePrice}
                ask={liveAsk ?? livePrice}
                bidText={bidText}
                askText={askText}
                dayPct={dayPct}
                dayText={dayText}
                className="ml-auto min-w-0 overflow-hidden sm:ml-0.5"
              />
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {/* De sessie stond op de weggehaalde tweede regel. Hij hoort bij
                  de koers, dus schuift hij mee naar deze regel -- en verdwijnt
                  als eerste zodra het krap wordt, want hij verandert per uur
                  en de koers per tik. */}
              <span
                className="hidden shrink-0 text-right text-[9px] font-semibold uppercase tracking-[0.14em] sm:inline"
                style={{ color: chartTheme.isDark ? "rgba(104,108,120,0.86)" : "rgba(120,118,114,0.75)" }}
              >
                {sessionCopy()}
              </span>
              {data.accountChoices.length > 1 ? (
                <div className="relative min-w-0 max-w-[9.5rem] shrink-0">
                  <select
                    value={accountId ?? ""}
                    onChange={(e) => goAccount(e.target.value)}
                    className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                    aria-label="Account"
                  >
                    {data.accountChoices.map((a) => (
                      <option key={a.brokerAccountId} value={a.brokerAccountId}>{a.label}</option>
                    ))}
                  </select>
                  <div
                    className="pointer-events-none flex min-w-0 items-center rounded-lg border border-emerald-400/25 bg-emerald-400/[0.10] px-2.5 py-1 pr-6"
                    aria-hidden
                  >
                    <span className="block min-w-0 truncate text-[10px] font-semibold text-emerald-100/90">
                      {data.accountChoices.find((a) => a.brokerAccountId === accountId)?.label
                        ?? accountLabel
                        ?? "Account"}
                    </span>
                  </div>
                  <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-emerald-200/65" />
                </div>
              ) : null}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="tos-chart-fullscreen-btn grid h-6 w-6 shrink-0 place-items-center rounded-md border border-white/[0.08] bg-white/[0.04] text-white/50 transition-colors hover:bg-white/[0.08] hover:text-white/70"
                aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              >
                {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
              </button>
            </div>
          </div>

        </div>

        {false ? (
        <>
        <button
          type="button"
          onClick={() => setToolRailOpen((v) => !v)}
          className={`absolute left-0 top-0 z-40 grid h-14 w-6 place-items-center rounded-r-2xl border border-l-0 transition ${
            toolRailOpen
              ? chartTheme.isDark
                ? "border-white/[0.18] bg-white/[0.10] text-white shadow-[0_0_14px_rgba(255,255,255,0.12)] backdrop-blur"
                : "border-black/[0.12] bg-[#d7d6d0]/95 text-black/80 shadow-none"
              : chartTheme.isDark
                ? "border-white/[0.10] bg-black/42 text-white/82 backdrop-blur"
                : "border-transparent bg-transparent text-black/45 shadow-none"
          }`}
          style={{ top: isTabletLayout ? "var(--tos-tablet-chart-header-h)" : "calc(env(safe-area-inset-top, 0px) + 5rem)" }}
          aria-label="Toggle chart tools drawer"
        >
          <span className="h-7 w-1 rounded-full bg-current opacity-75" aria-hidden />
        </button>

        <div
          className={`absolute left-0 top-0 z-30 overflow-y-auto rounded-r-2xl border border-l-0 p-2.5 transition-[transform,opacity] ${
            chartTheme.isDark
              ? "border-white/16 bg-[rgba(20,22,28,0.64)]"
              : "border-black/20 bg-[rgba(242,244,246,0.95)]"
          } ${
            toolRailOpen
              ? chartTheme.isDark
                ? "translate-x-6 opacity-100 shadow-[0_10px_24px_rgba(0,0,0,0.28)]"
                : "translate-x-6 opacity-100 shadow-none"
              : "pointer-events-none -translate-x-full opacity-0"
          }`}
          style={{
            top: isTabletLayout ? "calc(var(--tos-tablet-chart-header-h) - 0.35rem)" : "calc(env(safe-area-inset-top, 0px) + 4.6rem)",
            width: isTabletLayout ? "min(22rem, calc(100% - 5rem))" : "calc(100% - 80px)",
            maxHeight: isTabletLayout
              ? "calc(100% - var(--tos-tablet-chart-header-h) - 0.5rem)"
              : "calc(100% - env(safe-area-inset-top, 0px) - 5rem)",
            backdropFilter: chartTheme.isDark && toolRailOpen ? "blur(14px)" : "none",
            WebkitBackdropFilter: chartTheme.isDark && toolRailOpen ? "blur(14px)" : "none",
          }}
        >
          <div
            className={`mb-2 text-[9px] font-bold uppercase tracking-[0.2em] ${
              chartTheme.isDark ? "text-white/72" : "text-black/62"
            }`}
          >
            Tools + indicators
          </div>
          <div className="grid grid-cols-4 gap-1.5">
          {[
            { id: "axe", label: "AXE", icon: MessageSquare, active: false, action: () => router.push(chatQ(`[AXE · chart ${data.symbol} ${tfLabel}]\nRead this chart and tell me what matters now.`)) },
            {
              id: "fib",
              label: "Auto Fib",
              icon: Spline,
              active: hasFibAnnotation,
              action: () => toggleAutoAnnotation("fib_retracement"),
            },
            {
              id: "fibFlip",
              label: "Flip Fib",
              icon: ArrowUpDown,
              active: false,
              disabled: !hasFibAnnotation,
              action: flipFibAnnotation,
            },
            {
              id: "trend",
              label: "Auto Trend",
              icon: TrendingUp,
              active: hasTrendAnnotation,
              action: () => toggleAutoAnnotation("trendline"),
            },
            { id: "structure", label: "Structure", icon: Sparkles, active: Boolean(activeToolFlags.structure), action: () => toggleToolFlag("structure") },
            { id: "orderBlocks", label: "OB", icon: Layers, active: Boolean(activeToolFlags.orderBlocks), action: () => toggleToolFlag("orderBlocks") },
            { id: "fvg", label: "FVG", icon: Square, active: Boolean(activeToolFlags.fvg), action: () => toggleToolFlag("fvg") },
            { id: "ifvg", label: "iFVG", icon: GitBranch, active: Boolean(activeToolFlags.ifvg), action: () => toggleToolFlag("ifvg") },
            { id: "pdh", label: "PDH", icon: Maximize2, active: Boolean(activeToolFlags.pdh), action: () => toggleToolFlag("pdh") },
            { id: "pdl", label: "PDL", icon: Maximize2, active: Boolean(activeToolFlags.pdl), action: () => toggleToolFlag("pdl") },
            { id: "pdq", label: "PDQ", icon: Maximize2, active: Boolean(activeToolFlags.pdq), action: () => toggleToolFlag("pdq") },
            { id: "sessionOpen", label: "Open", icon: Sun, active: Boolean(activeToolFlags.sessionOpen), action: () => toggleToolFlag("sessionOpen") },
            { id: "supplyDemand", label: "S/D", icon: Layers, active: Boolean(activeToolFlags.supplyDemand), action: () => toggleToolFlag("supplyDemand") },
            { id: "swingPoints", label: "Swings", icon: GitBranch, active: Boolean(activeToolFlags.swingPoints), action: () => toggleToolFlag("swingPoints") },
            { id: "sweeps", label: "Sweeps", icon: Droplets, active: Boolean(activeToolFlags.sweeps), action: () => toggleToolFlag("sweeps") },
            { id: "equalHL", label: "EQH/L", icon: Minus, active: Boolean(activeToolFlags.equalHL), action: () => toggleToolFlag("equalHL") },
            { id: "premiumDiscount", label: "P/D", icon: Maximize2, active: Boolean(activeToolFlags.premiumDiscount), action: () => toggleToolFlag("premiumDiscount") },
            { id: "pwhl", label: "PWH/L", icon: Maximize2, active: Boolean(activeToolFlags.pwhl), action: () => toggleToolFlag("pwhl") },
            { id: "pmhl", label: "PMH/L", icon: Maximize2, active: Boolean(activeToolFlags.pmhl), action: () => toggleToolFlag("pmhl") },
            { id: "midnightOpen", label: "NY 00:00", icon: Sun, active: Boolean(activeToolFlags.midnightOpen), action: () => toggleToolFlag("midnightOpen") },
            { id: "sessions", label: "Sessions", icon: Clock, active: Boolean(activeToolFlags.sessions), action: () => toggleToolFlag("sessions") },
            { id: "killzones", label: "KZ", icon: Timer, active: Boolean(activeToolFlags.killzones), action: () => toggleToolFlag("killzones") },
            { id: "openingGaps", label: "NWOG/NDOG", icon: Columns2, active: Boolean(activeToolFlags.openingGaps), action: () => toggleToolFlag("openingGaps") },
            { id: "vwapBands", label: "VWAP σ", icon: Activity, active: Boolean(activeToolFlags.vwapBands), action: () => toggleToolFlag("vwapBands") },
            { id: "rsiDivergence", label: "RSI Div", icon: TrendingUp, active: Boolean(activeToolFlags.rsiDivergence), action: () => toggleToolFlag("rsiDivergence") },
            { id: "macdDivergence", label: "MACD Div", icon: Activity, active: Boolean(activeToolFlags.macdDivergence), action: () => toggleToolFlag("macdDivergence") },
            { id: "candlePatterns", label: "Patterns", icon: CandlestickChart, active: Boolean(activeToolFlags.candlePatterns), action: () => toggleToolFlag("candlePatterns") },
            { id: "chartPatterns", label: "Chart Pat.", icon: Shapes, active: Boolean(activeToolFlags.chartPatterns), action: () => toggleToolFlag("chartPatterns") },
            { id: "autoTrendlines", label: "Trendlines", icon: TrendingDown, active: Boolean(activeToolFlags.autoTrendlines), action: () => toggleToolFlag("autoTrendlines") },
            { id: "trendlineBreaks", label: "TL Breaks", icon: Zap, active: Boolean(activeToolFlags.trendlineBreaks), action: () => toggleToolFlag("trendlineBreaks") },
            { id: "ictMacros", label: "Macros", icon: AlarmClock, active: Boolean(activeToolFlags.ictMacros), action: () => toggleToolFlag("ictMacros") },
            // Future projection cursor — toggleable so traders who don't
            // need it can keep the chart frame totally clean. Persisted
            // per-symbol/timeframe via the cursor's own storage key.
            {
              id: "futureCursor",
              label: "Project",
              icon: MoveHorizontal,
              active: futureCursorEnabled,
              action: () => setFutureCursorEnabled((v) => !v),
            },
          ].map((item) => {
            const Icon = item.icon;
            const isDisabled = "disabled" in item && item.disabled;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                disabled={isDisabled}
                title={item.label}
                className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[10px] transition ${
                  isDisabled
                    ? chartTheme.isDark
                      ? "cursor-not-allowed border-white/[0.04] bg-white/[0.02] text-tos-dim opacity-50"
                      : "cursor-not-allowed border-black/[0.08] bg-black/[0.03] text-black/35 opacity-60"
                    : item.active
                      ? chartTheme.isDark
                        ? "border-white/[0.14] bg-white/[0.08] text-white"
                        : "border-cyan-700/40 bg-cyan-500/14 text-cyan-900"
                      : chartTheme.isDark
                        ? "border-white/[0.06] bg-white/[0.035] text-tos-muted hover:text-white"
                        : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-black"
                }`}
                aria-label={item.label}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-wide">{item.label}</span>
              </button>
            );
          })}

          <div className="col-span-4 mt-1 border-t border-white/[0.08] pt-2">
            <div className={`mb-1 text-[8px] font-bold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-white/60" : "text-black/55"}`}>
              Draw
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                {
                  id: "draw-line",
                  label: "Line",
                  icon: TrendingUp,
                  active: drawingMode === "trendline",
                  action: () => (drawingMode === "trendline" ? cancelDrawing() : startDrawing("trendline")),
                },
                {
                  id: "draw-rect",
                  label: "Rect",
                  icon: Square,
                  active: drawingMode === "rectangle",
                  action: () => (drawingMode === "rectangle" ? cancelDrawing() : startDrawing("rectangle")),
                },
                {
                  id: "draw-text",
                  label: "Text",
                  icon: Type,
                  active: drawingMode === "text",
                  action: () => (drawingMode === "text" ? cancelDrawing() : startDrawing("text")),
                },
                {
                  id: "draw-hline",
                  label: "H-Line",
                  icon: Minus,
                  active: drawingMode === "horizontal_level",
                  action: () =>
                    drawingMode === "horizontal_level"
                      ? cancelDrawing()
                      : startDrawing("horizontal_level"),
                },
                {
                  id: "draw-clear",
                  label: "Clear",
                  icon: Trash2,
                  active: false,
                  action: () => clearAllDrawings(),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.action}
                    title={item.label}
                    className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[10px] transition ${
                      item.active
                        ? chartTheme.isDark
                          ? "border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
                          : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                        : chartTheme.isDark
                          ? "border-white/[0.06] bg-white/[0.035] text-tos-muted hover:text-white"
                          : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-black"
                    }`}
                    aria-label={item.label}
                    aria-pressed={item.active}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                    <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-wide">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="col-span-4 mt-1 border-t border-white/[0.08] pt-2">
            <div className={`mb-1 text-[8px] font-bold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-white/60" : "text-black/55"}`}>
              Indicators
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: "volume", label: "VOL", icon: BarChart3 },
                { id: "ma", label: "MA", icon: LineChart },
                { id: "macd", label: "MACD", icon: Activity },
                { id: "bollinger", label: "BOL", icon: BarChart2 },
                { id: "rsi", label: "RSI", icon: Activity },
                { id: "stoch", label: "STOCH", icon: Activity },
                { id: "adx", label: "ADX", icon: Activity },
                { id: "vwap", label: "VWAP", icon: Landmark },
                { id: "poc", label: "POC", icon: Crosshair },
              ].map((item) => {
                const Icon = item.icon;
                const active = Boolean(indicatorToolFlags[item.id]) && (canFullIndicators || !PRO_ONLY_INDICATORS.has(item.id));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleIndicatorFlag(item.id)}
                    title={item.label}
                    className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[10px] transition ${
                      active
                        ? chartTheme.isDark
                          ? "border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
                          : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                        : chartTheme.isDark
                          ? "border-white/[0.06] bg-white/[0.035] text-tos-muted hover:text-cyan-100"
                          : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                    }`}
                    aria-label={`Toggle ${item.label}`}
                    aria-pressed={active}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                    <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-wide">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {indicatorToolFlags.ma ? (
            <div className="col-span-4 mt-1 flex items-center gap-1.5 border-t border-white/[0.08] pt-2">
              <span className={`text-[8px] font-bold uppercase tracking-widest ${chartTheme.isDark ? "text-cyan-100/60" : "text-cyan-900/70"}`}>MA</span>
              {([9, 20, 50, 200] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => {
                    setMaPeriod(period);
                    try { savePref("axe.chart.maPeriod", String(period)); } catch { /* ignore */ }
                  }}
                  className={`rounded-md border px-1.5 py-0.5 text-[9px] font-semibold transition ${
                    maPeriod === period
                      ? chartTheme.isDark
                        ? "border-cyan-300/45 bg-cyan-400/16 text-cyan-100"
                        : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                      : chartTheme.isDark
                        ? "border-white/[0.06] bg-white/[0.03] text-tos-muted hover:text-cyan-100"
                        : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                  }`}
                >
                  {period}
                </button>
              ))}
              <button
                type="button"
                onClick={toggleMaType}
                className={`ml-auto rounded-md border px-1.5 py-0.5 text-[9px] font-bold transition ${
                  maType === "ema"
                    ? chartTheme.isDark
                      ? "border-cyan-300/45 bg-cyan-400/16 text-cyan-100"
                      : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                    : chartTheme.isDark
                      ? "border-white/[0.06] bg-white/[0.03] text-tos-muted hover:text-cyan-100"
                      : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                }`}
                title={`Switch to ${maType === "sma" ? "EMA" : "SMA"}`}
              >
                {maType === "ema" ? "EMA" : "SMA"}
              </button>
            </div>
          ) : null}

          {(() => {
            const enabledPanes = paneOrder.filter((m) => indicatorToolFlags[m] && (canFullIndicators || !PRO_ONLY_INDICATORS.has(m)));
            if (enabledPanes.length < 2) return null;
            const labels: Record<string, string> = { volume: "VOL", rsi: "RSI", macd: "MACD" };
            return (
              <div className="col-span-4 mt-1 border-t border-white/[0.08] pt-2">
                <div className={`mb-1 text-[8px] font-bold uppercase tracking-widest ${chartTheme.isDark ? "text-cyan-100/60" : "text-cyan-900/70"}`}>
                  Pane order
                </div>
                <div className="flex flex-col gap-0.5">
                  {enabledPanes.map((mode, i) => (
                    <div key={mode} className="flex items-center gap-1">
                      <span className={`min-w-[2.2rem] text-[9px] font-semibold ${chartTheme.isDark ? "text-white/75" : "text-black/75"}`}>
                        {labels[mode] ?? mode.toUpperCase()}
                      </span>
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => movePaneInOrder(mode, -1)}
                        className={`rounded border px-1 py-0.5 text-[8px] ${
                          i === 0
                            ? chartTheme.isDark
                              ? "border-white/[0.04] text-white/25"
                              : "border-black/[0.08] text-black/30"
                            : chartTheme.isDark
                              ? "border-white/[0.08] text-white/65 hover:text-white"
                              : "border-black/[0.16] text-black/65 hover:text-black"
                        }`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={i === enabledPanes.length - 1}
                        onClick={() => movePaneInOrder(mode, 1)}
                        className={`rounded border px-1 py-0.5 text-[8px] ${
                          i === enabledPanes.length - 1
                            ? chartTheme.isDark
                              ? "border-white/[0.04] text-white/25"
                              : "border-black/[0.08] text-black/30"
                            : chartTheme.isDark
                              ? "border-white/[0.08] text-white/65 hover:text-white"
                              : "border-black/[0.16] text-black/65 hover:text-black"
                        }`}
                      >
                        ↓
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* OB count picker — only visible while the OB indicator is on.
              Lets the user choose how many bullish + bearish blocks to
              show (1 each = cleanest, up to 3 each for context). */}
          {canFullIndicators && activeToolFlags.orderBlocks ? (
            <div className={`col-span-4 mt-1 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
              chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
            }`}>
              <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                OB · per side
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((value) => {
                  const isActive = orderBlockCount === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => updateOrderBlockCount(value as 1 | 2 | 3)}
                      className={`grid h-6 w-6 place-items-center rounded-md border text-[10px] font-semibold transition ${
                        isActive
                          ? chartTheme.isDark
                            ? "border-white/[0.16] bg-white/[0.10] text-white"
                            : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                          : chartTheme.isDark
                            ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                            : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                      }`}
                      aria-label={`Show ${value} order block${value === 1 ? "" : "s"} per direction`}
                      aria-pressed={isActive}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* FVG count picker — mirrors OB / iFVG. Latest N bullish + N
              bearish unmitigated gaps. Only visible while FVG is on. */}
          {canFullIndicators && activeToolFlags.fvg ? (
            <div className={`col-span-4 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
              chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
            }`}>
              <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                FVG · per side
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((value) => {
                  const isActive = fvgCount === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => updateFvgCount(value as 1 | 2 | 3)}
                      className={`grid h-6 w-6 place-items-center rounded-md border text-[10px] font-semibold transition ${
                        isActive
                          ? chartTheme.isDark
                            ? "border-white/[0.16] bg-white/[0.10] text-white"
                            : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                          : chartTheme.isDark
                            ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                            : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                      }`}
                      aria-label={`Show ${value} FVG${value === 1 ? "" : "s"} per direction`}
                      aria-pressed={isActive}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* iFVG count picker — same UX as OB. Only visible while iFVG
              is on. Useful iFVGs (no second mitigation) extend forward
              to the future-projection cursor; reclaimed ones stop at
              the inversion candle. */}
          {canFullIndicators && activeToolFlags.ifvg ? (
            <div className={`col-span-4 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
              chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
            }`}>
              <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                iFVG · per side
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((value) => {
                  const isActive = inverseFvgCount === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => updateInverseFvgCount(value as 1 | 2 | 3)}
                      className={`grid h-6 w-6 place-items-center rounded-md border text-[10px] font-semibold transition ${
                        isActive
                          ? chartTheme.isDark
                            ? "border-white/[0.16] bg-white/[0.10] text-white"
                            : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                          : chartTheme.isDark
                            ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                            : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                      }`}
                      aria-label={`Show ${value} iFVG${value === 1 ? "" : "s"} per direction`}
                      aria-pressed={isActive}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Projection count picker — visible when "Project" mode is on.
              Controls how many of each indicator (OB / FVG / iFVG)
              extend forward to the projection cursor. 1 = only the
              latest, 2 / 3 = latest two / three. */}
          {futureCursorEnabled ? (
            <div className={`col-span-4 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
              chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
            }`}>
              <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                Project · per side
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((value) => {
                  const isActive = projectionCount === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => updateProjectionCount(value as 1 | 2 | 3)}
                      className={`grid h-6 w-6 place-items-center rounded-md border text-[10px] font-semibold transition ${
                        isActive
                          ? chartTheme.isDark
                            ? "border-white/[0.16] bg-white/[0.10] text-white"
                            : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                          : chartTheme.isDark
                            ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                            : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                      }`}
                      aria-label={`Project ${value} indicator${value === 1 ? "" : "s"} per direction`}
                      aria-pressed={isActive}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Auto-Fib source picker — appears whenever a Fib annotation
              is on the chart. "Auto" picks the latest good leg, "Swing"
              forces market-structure (HH/HL or LH/LL), "Day" maps the
              fib across yesterday's PDH ↔ PDL range, "S/D" anchors the
              fib to the same swing High / Low the standalone Supply /
              Demand indicator uses (so band edges and fib 0% / 100%
              snap to the same levels). */}
          {hasFibAnnotation ? (
            <>
              <div className={`col-span-4 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
              }`}>
                <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                  Fib · source
                </span>
                <div className="flex items-center gap-1">
                  {([
                    { value: "auto", label: "Auto" },
                    { value: "swing", label: "Swing" },
                    { value: "pd", label: "Day" },
                  ] as Array<{ value: FibMode; label: string }>).map((opt) => {
                    const isActive = fibMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateFibMode(opt.value)}
                        className={`grid h-6 min-w-[2.4rem] place-items-center rounded-md border px-1.5 text-[9.5px] font-semibold uppercase tracking-wide transition ${
                          isActive
                            ? chartTheme.isDark
                              ? "border-white/[0.16] bg-white/[0.10] text-white"
                              : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                            : chartTheme.isDark
                              ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                              : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                        }`}
                        aria-label={`Fib source ${opt.label}`}
                        aria-pressed={isActive}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-fib extension pills. Default is left=off (3-bar
                  visual clip in front of the live candle) + right=on
                  (auto-fib forward projection). Trader can toggle either
                  side independently to widen or tighten the rendered fib
                  without touching the underlying anchors. Persisted on
                  every fib annotation via setFibExtendOnAll. */}
              <div className={`col-span-4 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
              }`}>
                <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                  Fib · extend
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFibExtendOnAll("extendLeft", !allFibsExtendLeft)}
                    className={`grid h-6 min-w-[2.4rem] place-items-center rounded-md border px-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${
                      allFibsExtendLeft
                        ? chartTheme.isDark
                          ? "border-white/[0.16] bg-white/[0.10] text-white"
                          : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                        : chartTheme.isDark
                          ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                          : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                    }`}
                    aria-label="Extend fib lines left"
                    aria-pressed={allFibsExtendLeft}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    onClick={() => setFibExtendOnAll("extendRight", !allFibsExtendRight)}
                    className={`grid h-6 min-w-[2.4rem] place-items-center rounded-md border px-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${
                      allFibsExtendRight
                        ? chartTheme.isDark
                          ? "border-white/[0.16] bg-white/[0.10] text-white"
                          : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                        : chartTheme.isDark
                          ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                          : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                    }`}
                    aria-label="Extend fib lines right"
                    aria-pressed={allFibsExtendRight}
                  >
                    →
                  </button>
                </div>
              </div>

              {fibMode === "swing" ? (
                <div className={`col-span-4 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                  chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
                }`}>
                  <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                    Swing leg
                  </span>
                  <div className="flex items-center gap-1">
                    {([
                      { value: 0, label: "0" },
                      { value: 1, label: "-1" },
                      { value: 2, label: "-2" },
                      { value: 3, label: "-3" },
                    ] as Array<{ value: 0 | 1 | 2 | 3; label: string }>).map((opt) => {
                      const isActive = fibSwingOffset === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateFibSwingOffset(opt.value)}
                          className={`grid h-6 min-w-[1.8rem] place-items-center rounded-md border px-1.5 text-[9.5px] font-semibold uppercase tracking-wide transition ${
                            isActive
                              ? chartTheme.isDark
                                ? "border-white/[0.16] bg-white/[0.10] text-white"
                                : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                              : chartTheme.isDark
                                ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                                : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                          }`}
                          aria-label={`Use swing leg ${opt.label}`}
                          aria-pressed={isActive}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
          </div>
        </div>
        </>
        ) : null}

        {indicatorCardOpen ? (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-start justify-center px-3 py-3">
            <div
              className={`pointer-events-auto max-h-[calc(100%-1.5rem)] w-full max-w-[24rem] overflow-y-auto overscroll-contain rounded-2xl border p-3 shadow-[0_18px_44px_rgba(0,0,0,0.42)] backdrop-blur-xl ${
                chartTheme.isDark
                  ? "border-white/16 bg-[rgba(20,22,28,0.78)]"
                  : "border-black/20 bg-[rgba(242,244,246,0.96)]"
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <div>
                  <p className={`text-[9px] font-bold uppercase tracking-[0.22em] ${chartTheme.isDark ? "text-white/72" : "text-black/62"}`}>
                    Tools + Indicators
                  </p>
                  <p className={`mt-0.5 text-[10px] ${chartTheme.isDark ? "text-tos-muted" : "text-black/55"}`}>
                    Full chart controls
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIndicatorCardOpen(false)}
                  className={`rounded-lg border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${
                    chartTheme.isDark
                      ? "border-white/[0.08] bg-white/[0.04] text-white/70"
                      : "border-black/[0.14] bg-white/70 text-black/65"
                  }`}
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: "axe", label: "AXE", icon: MessageSquare, active: false, action: () => router.push(chatQ(`[AXE · chart ${data.symbol} ${tfLabel}]\nRead this chart and tell me what matters now.`)) },
                  { id: "fib", label: "Auto Fib", icon: Spline, active: hasFibAnnotation, action: () => toggleAutoAnnotation("fib_retracement") },
                  { id: "fibFlip", label: "Flip Fib", icon: ArrowUpDown, active: false, disabled: !hasFibAnnotation, action: flipFibAnnotation },
                  { id: "trend", label: "Auto Trend", icon: TrendingUp, active: hasTrendAnnotation, action: () => toggleAutoAnnotation("trendline") },
                  { id: "structure", label: "Structure", icon: Sparkles, active: Boolean(activeToolFlags.structure), action: () => toggleToolFlag("structure") },
                  { id: "orderBlocks", label: "OB", icon: Layers, active: Boolean(activeToolFlags.orderBlocks), action: () => toggleToolFlag("orderBlocks") },
                  { id: "fvg", label: "FVG", icon: Square, active: Boolean(activeToolFlags.fvg), action: () => toggleToolFlag("fvg") },
                  { id: "ifvg", label: "iFVG", icon: GitBranch, active: Boolean(activeToolFlags.ifvg), action: () => toggleToolFlag("ifvg") },
                  { id: "pdh", label: "PDH", icon: Maximize2, active: Boolean(activeToolFlags.pdh), action: () => toggleToolFlag("pdh") },
                  { id: "pdl", label: "PDL", icon: Maximize2, active: Boolean(activeToolFlags.pdl), action: () => toggleToolFlag("pdl") },
                  { id: "pdq", label: "PDQ", icon: Maximize2, active: Boolean(activeToolFlags.pdq), action: () => toggleToolFlag("pdq") },
                  { id: "sessionOpen", label: "Open", icon: Sun, active: Boolean(activeToolFlags.sessionOpen), action: () => toggleToolFlag("sessionOpen") },
                  { id: "supplyDemand", label: "S/D", icon: Layers, active: Boolean(activeToolFlags.supplyDemand), action: () => toggleToolFlag("supplyDemand") },
                  { id: "swingPoints", label: "Swings", icon: GitBranch, active: Boolean(activeToolFlags.swingPoints), action: () => toggleToolFlag("swingPoints") },
                  { id: "sweeps", label: "Sweeps", icon: Droplets, active: Boolean(activeToolFlags.sweeps), action: () => toggleToolFlag("sweeps") },
                  { id: "equalHL", label: "EQH/L", icon: Minus, active: Boolean(activeToolFlags.equalHL), action: () => toggleToolFlag("equalHL") },
                  { id: "premiumDiscount", label: "P/D", icon: Maximize2, active: Boolean(activeToolFlags.premiumDiscount), action: () => toggleToolFlag("premiumDiscount") },
                  { id: "pwhl", label: "PWH/L", icon: Maximize2, active: Boolean(activeToolFlags.pwhl), action: () => toggleToolFlag("pwhl") },
                  { id: "pmhl", label: "PMH/L", icon: Maximize2, active: Boolean(activeToolFlags.pmhl), action: () => toggleToolFlag("pmhl") },
                  { id: "midnightOpen", label: "NY 00:00", icon: Sun, active: Boolean(activeToolFlags.midnightOpen), action: () => toggleToolFlag("midnightOpen") },
                  { id: "sessions", label: "Sessions", icon: Clock, active: Boolean(activeToolFlags.sessions), action: () => toggleToolFlag("sessions") },
                  { id: "killzones", label: "KZ", icon: Timer, active: Boolean(activeToolFlags.killzones), action: () => toggleToolFlag("killzones") },
                  { id: "openingGaps", label: "NWOG/NDOG", icon: Columns2, active: Boolean(activeToolFlags.openingGaps), action: () => toggleToolFlag("openingGaps") },
                  { id: "vwapBands", label: "VWAP σ", icon: Activity, active: Boolean(activeToolFlags.vwapBands), action: () => toggleToolFlag("vwapBands") },
                  { id: "rsiDivergence", label: "RSI Div", icon: TrendingUp, active: Boolean(activeToolFlags.rsiDivergence), action: () => toggleToolFlag("rsiDivergence") },
                  { id: "macdDivergence", label: "MACD Div", icon: Activity, active: Boolean(activeToolFlags.macdDivergence), action: () => toggleToolFlag("macdDivergence") },
                  { id: "candlePatterns", label: "Patterns", icon: CandlestickChart, active: Boolean(activeToolFlags.candlePatterns), action: () => toggleToolFlag("candlePatterns") },
                  { id: "chartPatterns", label: "Chart Pat.", icon: Shapes, active: Boolean(activeToolFlags.chartPatterns), action: () => toggleToolFlag("chartPatterns") },
                  { id: "autoTrendlines", label: "Trendlines", icon: TrendingDown, active: Boolean(activeToolFlags.autoTrendlines), action: () => toggleToolFlag("autoTrendlines") },
                  { id: "trendlineBreaks", label: "TL Breaks", icon: Zap, active: Boolean(activeToolFlags.trendlineBreaks), action: () => toggleToolFlag("trendlineBreaks") },
                  { id: "ictMacros", label: "Macros", icon: AlarmClock, active: Boolean(activeToolFlags.ictMacros), action: () => toggleToolFlag("ictMacros") },
                  { id: "futureCursor", label: "Project", icon: MoveHorizontal, active: futureCursorEnabled, action: () => setFutureCursorEnabled((v) => !v) },
                ].map((item) => {
                  const Icon = item.icon;
                  const isDisabled = "disabled" in item && item.disabled;
                  return (
                    <button
                      key={`card-tool-${item.id}`}
                      type="button"
                      onClick={item.action}
                      disabled={isDisabled}
                      title={item.label}
                      className={`flex h-12 flex-col items-center justify-center rounded-xl border text-[10px] transition ${
                        isDisabled
                          ? chartTheme.isDark
                            ? "cursor-not-allowed border-white/[0.04] bg-white/[0.02] text-tos-dim opacity-50"
                            : "cursor-not-allowed border-black/[0.08] bg-black/[0.03] text-black/35 opacity-60"
                          : item.active
                            ? chartTheme.isDark
                              ? "border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
                              : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                            : chartTheme.isDark
                              ? "border-white/[0.06] bg-white/[0.035] text-tos-muted hover:text-cyan-100"
                              : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                      }`}
                      aria-label={item.label}
                      aria-pressed={item.active}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                      <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-wide">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className={`mt-2 border-t pt-2 ${chartTheme.isDark ? "border-white/[0.08]" : "border-black/[0.12]"}`}>
                <div className={`mb-1 text-[8px] font-bold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-white/60" : "text-black/55"}`}>
                  Draw
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: "draw-line", label: "Line", icon: TrendingUp, active: drawingMode === "trendline", action: () => (drawingMode === "trendline" ? cancelDrawing() : startDrawing("trendline")) },
                    { id: "draw-rect", label: "Rect", icon: Square, active: drawingMode === "rectangle", action: () => (drawingMode === "rectangle" ? cancelDrawing() : startDrawing("rectangle")) },
                    { id: "draw-text", label: "Text", icon: Type, active: drawingMode === "text", action: () => (drawingMode === "text" ? cancelDrawing() : startDrawing("text")) },
                    { id: "draw-hline", label: "H-Line", icon: Minus, active: drawingMode === "horizontal_level", action: () => (drawingMode === "horizontal_level" ? cancelDrawing() : startDrawing("horizontal_level")) },
                    { id: "draw-clear", label: "Clear", icon: Trash2, active: false, action: () => clearAllDrawings() },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={`card-${item.id}`}
                        type="button"
                        onClick={item.action}
                        title={item.label}
                        className={`flex h-12 flex-col items-center justify-center rounded-xl border text-[10px] transition ${
                          item.active
                            ? chartTheme.isDark
                              ? "border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
                              : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                            : chartTheme.isDark
                              ? "border-white/[0.06] bg-white/[0.035] text-tos-muted hover:text-cyan-100"
                              : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                        }`}
                        aria-label={item.label}
                        aria-pressed={item.active}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                        <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-wide">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`mt-2 border-t pt-2 ${chartTheme.isDark ? "border-white/[0.08]" : "border-black/[0.12]"}`}>
                <div className={`mb-1 text-[8px] font-bold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-white/60" : "text-black/55"}`}>
                  Indicators
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: "volume", label: "VOL", icon: BarChart3 },
                    { id: "ma", label: "MA", icon: LineChart },
                    { id: "macd", label: "MACD", icon: Activity },
                    { id: "bollinger", label: "BOL", icon: BarChart2 },
                    { id: "rsi", label: "RSI", icon: Activity },
                    { id: "stoch", label: "STOCH", icon: Activity },
                    { id: "adx", label: "ADX", icon: Activity },
                    { id: "vwap", label: "VWAP", icon: Landmark },
                    { id: "poc", label: "POC", icon: Crosshair },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = Boolean(indicatorToolFlags[item.id]) && (canFullIndicators || !PRO_ONLY_INDICATORS.has(item.id));
                    return (
                      <button
                        key={`card-indicator-${item.id}`}
                        type="button"
                        onClick={() => toggleIndicatorFlag(item.id)}
                        title={item.label}
                        className={`flex h-12 flex-col items-center justify-center rounded-xl border text-[10px] transition ${
                          active
                            ? chartTheme.isDark
                              ? "border-cyan-300/35 bg-cyan-400/12 text-cyan-100"
                              : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                            : chartTheme.isDark
                              ? "border-white/[0.06] bg-white/[0.035] text-tos-muted hover:text-cyan-100"
                              : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                        }`}
                        aria-label={`Toggle ${item.label}`}
                        aria-pressed={active}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                        <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-wide">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {indicatorToolFlags.ma ? (
                <div className={`mt-2 flex items-center gap-1.5 border-t pt-2 ${
                  chartTheme.isDark ? "border-white/[0.08]" : "border-black/[0.12]"
                }`}>
                  <span className={`text-[8px] font-bold uppercase tracking-widest ${chartTheme.isDark ? "text-cyan-100/60" : "text-cyan-900/70"}`}>MA</span>
                  {([9, 20, 50, 200] as const).map((period) => (
                    <button
                      key={`card-ma-${period}`}
                      type="button"
                      onClick={() => {
                        setMaPeriod(period);
                        try { savePref("axe.chart.maPeriod", String(period)); } catch { /* ignore */ }
                      }}
                      className={`rounded-md border px-1.5 py-0.5 text-[9px] font-semibold transition ${
                        maPeriod === period
                          ? chartTheme.isDark
                            ? "border-cyan-300/45 bg-cyan-400/16 text-cyan-100"
                            : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                          : chartTheme.isDark
                            ? "border-white/[0.06] bg-white/[0.03] text-tos-muted hover:text-cyan-100"
                            : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                      }`}
                    >
                      {period}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={toggleMaType}
                    className={`ml-auto rounded-md border px-1.5 py-0.5 text-[9px] font-bold transition ${
                      maType === "ema"
                        ? chartTheme.isDark
                          ? "border-cyan-300/45 bg-cyan-400/16 text-cyan-100"
                          : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                        : chartTheme.isDark
                          ? "border-white/[0.06] bg-white/[0.03] text-tos-muted hover:text-cyan-100"
                          : "border-black/[0.14] bg-white/[0.72] text-black/68 hover:text-cyan-900"
                    }`}
                  >
                    {maType === "ema" ? "EMA" : "SMA"}
                  </button>
                </div>
              ) : null}

              {(() => {
                const enabledPanes = paneOrder.filter((m) => indicatorToolFlags[m] && (canFullIndicators || !PRO_ONLY_INDICATORS.has(m)));
                if (enabledPanes.length < 2) return null;
                const labels: Record<string, string> = { volume: "VOL", rsi: "RSI", macd: "MACD" };
                return (
                  <div className={`mt-2 border-t pt-2 ${
                    chartTheme.isDark ? "border-white/[0.08]" : "border-black/[0.12]"
                  }`}>
                    <div className={`mb-1 text-[8px] font-bold uppercase tracking-widest ${chartTheme.isDark ? "text-cyan-100/60" : "text-cyan-900/70"}`}>
                      Pane order
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {enabledPanes.map((mode, i) => (
                        <div key={`card-pane-${mode}`} className="flex items-center gap-1">
                          <span className={`min-w-[2.2rem] text-[9px] font-semibold ${chartTheme.isDark ? "text-white/75" : "text-black/75"}`}>
                            {labels[mode] ?? mode.toUpperCase()}
                          </span>
                          <button
                            type="button"
                            disabled={i === 0}
                            onClick={() => movePaneInOrder(mode, -1)}
                            className={`rounded border px-1 py-0.5 text-[8px] ${
                              i === 0
                                ? chartTheme.isDark
                                  ? "border-white/[0.04] text-white/25"
                                  : "border-black/[0.08] text-black/30"
                                : chartTheme.isDark
                                  ? "border-white/[0.08] text-white/65 hover:text-white"
                                  : "border-black/[0.16] text-black/65 hover:text-black"
                            }`}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={i === enabledPanes.length - 1}
                            onClick={() => movePaneInOrder(mode, 1)}
                            className={`rounded border px-1 py-0.5 text-[8px] ${
                              i === enabledPanes.length - 1
                                ? chartTheme.isDark
                                  ? "border-white/[0.04] text-white/25"
                                  : "border-black/[0.08] text-black/30"
                                : chartTheme.isDark
                                  ? "border-white/[0.08] text-white/65 hover:text-white"
                                  : "border-black/[0.16] text-black/65 hover:text-black"
                            }`}
                          >
                            ↓
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {[
                canFullIndicators && activeToolFlags.orderBlocks
                  ? { key: "ob", label: "OB · per side", value: orderBlockCount, onChange: updateOrderBlockCount }
                  : null,
                canFullIndicators && activeToolFlags.fvg
                  ? { key: "fvg", label: "FVG · per side", value: fvgCount, onChange: updateFvgCount }
                  : null,
                canFullIndicators && activeToolFlags.ifvg
                  ? { key: "ifvg", label: "iFVG · per side", value: inverseFvgCount, onChange: updateInverseFvgCount }
                  : null,
                futureCursorEnabled
                  ? { key: "projection", label: "Project · per side", value: projectionCount, onChange: updateProjectionCount }
                  : null,
              ].filter((control): control is { key: string; label: string; value: 1 | 2 | 3; onChange: (next: 1 | 2 | 3) => void } => control != null).map((control) => (
                <div
                  key={`card-${control.key}`}
                  className={`mt-2 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                    chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
                  }`}
                >
                  <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                    {control.label}
                  </span>
                  <div className="flex items-center gap-1">
                    {([1, 2, 3] as const).map((value) => {
                      const isActive = control.value === value;
                      return (
                        <button
                          key={`card-${control.key}-${value}`}
                          type="button"
                          onClick={() => control.onChange(value)}
                          className={`grid h-6 w-6 place-items-center rounded-md border text-[10px] font-semibold transition ${
                            isActive
                              ? chartTheme.isDark
                                ? "border-white/[0.16] bg-white/[0.10] text-white"
                                : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                              : chartTheme.isDark
                                ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                                : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                          }`}
                          aria-label={`${control.label} ${value}`}
                          aria-pressed={isActive}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {hasFibAnnotation ? (
                <>
                  <div className={`mt-2 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                    chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
                  }`}>
                    <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                      Fib · source
                    </span>
                    <div className="flex items-center gap-1">
                      {([
                        { value: "auto", label: "Auto" },
                        { value: "swing", label: "Swing" },
                        { value: "pd", label: "Day" },
                      ] as Array<{ value: FibMode; label: string }>).map((opt) => {
                        const isActive = fibMode === opt.value;
                        return (
                          <button
                            key={`card-fib-source-${opt.value}`}
                            type="button"
                            onClick={() => updateFibMode(opt.value)}
                            className={`grid h-6 min-w-[2.4rem] place-items-center rounded-md border px-1.5 text-[9.5px] font-semibold uppercase tracking-wide transition ${
                              isActive
                                ? chartTheme.isDark
                                  ? "border-white/[0.16] bg-white/[0.10] text-white"
                                  : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                                : chartTheme.isDark
                                  ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                                  : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                            }`}
                            aria-label={`Fib source ${opt.label}`}
                            aria-pressed={isActive}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className={`mt-2 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                    chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
                  }`}>
                    <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                      Fib · extend
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setFibExtendOnAll("extendLeft", !allFibsExtendLeft)}
                        className={`grid h-6 min-w-[2.4rem] place-items-center rounded-md border px-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${
                          allFibsExtendLeft
                            ? chartTheme.isDark
                              ? "border-white/[0.16] bg-white/[0.10] text-white"
                              : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                            : chartTheme.isDark
                              ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                              : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                        }`}
                        aria-label="Extend fib lines left"
                        aria-pressed={allFibsExtendLeft}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => setFibExtendOnAll("extendRight", !allFibsExtendRight)}
                        className={`grid h-6 min-w-[2.4rem] place-items-center rounded-md border px-1.5 text-[10px] font-semibold uppercase tracking-wide transition ${
                          allFibsExtendRight
                            ? chartTheme.isDark
                              ? "border-white/[0.16] bg-white/[0.10] text-white"
                              : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                            : chartTheme.isDark
                              ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                              : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                        }`}
                        aria-label="Extend fib lines right"
                        aria-pressed={allFibsExtendRight}
                      >
                        →
                      </button>
                    </div>
                  </div>

                  {fibMode === "swing" ? (
                    <div className={`mt-2 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ${
                      chartTheme.isDark ? "border-white/[0.06] bg-white/[0.035]" : "border-black/[0.14] bg-white/[0.72]"
                    }`}>
                      <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${chartTheme.isDark ? "text-tos-muted" : "text-black/65"}`}>
                        Swing leg
                      </span>
                      <div className="flex items-center gap-1">
                        {([
                          { value: 0, label: "0" },
                          { value: 1, label: "-1" },
                          { value: 2, label: "-2" },
                          { value: 3, label: "-3" },
                        ] as Array<{ value: 0 | 1 | 2 | 3; label: string }>).map((opt) => {
                          const isActive = fibSwingOffset === opt.value;
                          return (
                            <button
                              key={`card-swing-leg-${opt.value}`}
                              type="button"
                              onClick={() => updateFibSwingOffset(opt.value)}
                              className={`grid h-6 min-w-[1.8rem] place-items-center rounded-md border px-1.5 text-[9.5px] font-semibold uppercase tracking-wide transition ${
                                isActive
                                  ? chartTheme.isDark
                                    ? "border-white/[0.16] bg-white/[0.10] text-white"
                                    : "border-cyan-700/45 bg-cyan-500/16 text-cyan-900"
                                  : chartTheme.isDark
                                    ? "border-white/[0.06] bg-white/[0.04] text-tos-muted hover:text-white"
                                    : "border-black/[0.14] bg-white/[0.8] text-black/68 hover:text-black"
                              }`}
                              aria-label={`Use swing leg ${opt.label}`}
                              aria-pressed={isActive}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Drawing overlays: must NOT steal chart pan/zoom except on handles */}
        <div className="pointer-events-none absolute inset-0 z-[25]">
          <FibAnnotationLayer
            annotations={annotations}
            canvasRef={canvasRef}
            digits={priceDigitsForSymbol(data.brokerSymbol)}
            onUpdate={updateAnnotation}
            onRemove={removeAnnotationById}
            futureProjectionX={futureProjectionX}
            lastBarTimeSec={recentCandleTimes[recentCandleTimes.length - 1] ?? null}
            prevBarTimeSec={recentCandleTimes[recentCandleTimes.length - 2] ?? null}
            isDark={chartTheme.isDark}
          />

          {/* Interactive Trendline layer — draggable endpoints */}
          <TrendlineAnnotationLayer
            annotations={annotations}
            canvasRef={canvasRef}
            onUpdate={updateAnnotation}
            onRemove={removeAnnotationById}
            futureProjectionX={futureProjectionX}
            isDark={chartTheme.isDark}
          />

          <RectangleAnnotationLayer
            annotations={annotations}
            canvasRef={canvasRef}
            onUpdate={updateAnnotation}
            onRemove={removeAnnotationById}
            isDark={chartTheme.isDark}
          />

          <TextAnnotationLayer
            annotations={annotations}
            canvasRef={canvasRef}
            onUpdate={updateAnnotation}
            onRemove={removeAnnotationById}
            isDark={chartTheme.isDark}
          />

          <HorizontalLevelAnnotationLayer
            annotations={annotations}
            canvasRef={canvasRef}
            onUpdate={updateAnnotation}
            onRemove={removeAnnotationById}
            isDark={chartTheme.isDark}
          />
        </div>

        {/* Failure overlay sits on top of the chart frame so layout stays stable */}
        {failureCopy ? (
          <div className="absolute inset-0 z-20 flex items-end justify-center bg-gradient-to-b from-[#04070C]/35 via-[#04070C]/72 to-[#04070C]/96 p-4 sm:items-center">
            <GlassPanel className="w-full max-w-md p-4 sm:p-5" glow="none">
              {data.candles.length === 0 ? (
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400/70" />
                  <span className="text-[11px] font-medium uppercase tracking-widest text-white/40">
                    {data.failure === "broker_symbol_not_found"
                      ? "Mapping symbol"
                      : data.failure === "market_data_unavailable"
                        ? "Checking market data"
                        : data.failure === "metaapi_timeout"
                          ? "MetaAPI timed out"
                        : "Checking broker data"}
                  </span>
                </div>
              ) : null}
              <p className="text-sm font-semibold text-tos-text">{failureCopy.title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-tos-muted">{failureCopy.body}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                {data.failure === "account_not_connected" || data.failure === "provider_not_configured" ? (
                  <Link
                    href="/accounts"
                    className="rounded-lg border border-white/[0.10] bg-white/[0.05] px-3 py-1.5 font-semibold text-white/90 hover:bg-white/[0.08]"
                  >
                    Connect account
                  </Link>
                ) : (
                  <Link
                    href="/accounts"
                    className="rounded-lg border border-white/[0.10] bg-white/[0.05] px-3 py-1.5 font-semibold text-white/90 hover:bg-white/[0.08]"
                  >
                    Sync account
                  </Link>
                )}
                {data.failure === "candles_unavailable" || data.failure === "broker_symbol_not_found" ? (
                  <button
                    type="button"
                    onClick={() => goTf("h1")}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 font-semibold text-tos-muted hover:bg-white/[0.08]"
                  >
                    Try H1
                  </button>
                ) : null}
                {/* Quick switch to demo when broker account is failing */}
                {data.accountChoices.length > 1 &&
                  data.account?.connectionMethod !== "demo_paper" &&
                  data.accountChoices.find((a) => a.connectionMethod === "demo_paper") ? (
                  <button
                    type="button"
                    onClick={() => {
                      const demo = data.accountChoices.find((a) => a.connectionMethod === "demo_paper");
                      if (demo) goAccount(demo.brokerAccountId);
                    }}
                    className="rounded-lg border border-cyan-400/25 bg-cyan-400/[0.08] px-3 py-1.5 font-semibold text-cyan-300/90 hover:bg-cyan-400/[0.14]"
                  >
                    Use Demo
                  </button>
                ) : null}
                <Link
                  href={chatQ(`Help me debug my MT5 chart on ${data.symbol} ${tfLabel}. Failure: ${data.failure}.`)}
                  className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 font-semibold text-tos-muted hover:bg-white/[0.08]"
                >
                  Ask AXE
                </Link>
              </div>
            </GlassPanel>
          </div>
        ) : null}

        {/* Floating reset button removed — chart reset accessible via
            long-press or indicator tool rail instead. */}

        {/* Floating toast: lives INSIDE the chart frame so it can never push the
            indicator panes or the execution bar around. pointer-events:none so
            it doesn't steal chart pan/zoom. */}
        {snapshotMessage ? (
          <div className="pointer-events-none absolute bottom-3 left-3 z-30 max-w-[68%] rounded-lg border border-white/10 bg-black/76 px-2.5 py-1 text-[11px] font-medium text-tos-muted shadow-[0_10px_30px_rgba(0,0,0,0.45)] backdrop-blur">
            {snapshotMessage}
          </div>
        ) : null}

        {/* "Running TF" orb removed — the AxeBreatheLoader particle globe
            was visually distracting on every TF/symbol switch. The chart
            already shows candles appearing; no extra indicator needed. */}
        {chartNotices.map((notice, idx) => (
          <ChartDismissibleNotice
            key={notice.key}
            noticeKey={notice.key}
            tone={notice.tone}
            dismissed={isChartNoticeDismissed(notice.key)}
            onDismiss={dismissChartNotice}
            bottomOffset={chartNoticeBottom}
            stackIndex={idx}
          >
            {notice.content}
          </ChartDismissibleNotice>
        ))}
      </div>
      </div>

      {/* Indicator panes hidden in landscape immersive — keeps room for dates + execution bar */}
      {!isFullscreen
        ? (() => {
        const enabledPanesList = paneOrder.filter((m) => indicatorToolFlags[m] && (canFullIndicators || !PRO_ONLY_INDICATORS.has(m)));
        const multiPane = enabledPanesList.length > 1;
        return enabledPanesList.map((mode, idx) => (
          <ResizablePane
            key={mode}
            height={paneHeights[mode]}
            onResize={(next) => setPaneHeight(mode, next)}
            minHeight={70}
            maxHeight={mode === "volume" ? 260 : 280}
            ariaLabel={`Resize ${mode.toUpperCase()} pane`}
            onMoveUp={multiPane && idx > 0 ? () => movePaneInOrder(mode, -1) : undefined}
            onMoveDown={multiPane && idx < enabledPanesList.length - 1 ? () => movePaneInOrder(mode, 1) : undefined}
          >
            <IndicatorPane mode={mode} candles={liveCandles} canvasRef={canvasRef} theme={chartTheme} />
            {canFullIndicators && ((mode === "rsi" && activeToolFlags.rsiDivergence) || (mode === "macd" && activeToolFlags.macdDivergence)) ? (
              <DivergencePaneOverlay mode={mode} candles={liveCandles} canvasRef={canvasRef} colors={DIVERGENCE_PANE_COLORS} />
            ) : null}
          </ResizablePane>
        ));
      })()
        : null}

      {/* Live open-book risk — SL/TP scenarios for active account */}
      {(demoBook.all.length > 0 || overlays.length > 0 || (isDemoAccount ? demoPending.all.length : displayPendingOrders.length) > 0) && !isFullscreen ? (
        <div className="shrink-0 border-t border-white/[0.05] px-2 py-1">
          <AccountRiskBand
            compact
            openPositions={overlays.map((p) => ({
              id: p.id,
              symbol: data.symbol,
              side: p.side,
              volume: p.volume,
              entryPrice: p.entryPrice ?? livePrice ?? data.lastPrice ?? 0,
              stopLoss: p.stopLoss,
              takeProfit: p.takeProfit,
              livePrice,
              profit: p.profit,
            }))}
            demoPositions={demoBook.all.map((p) => ({
              id: p.id,
              symbol: p.symbol,
              side: p.side,
              volume: p.volume,
              entryPrice: p.entryPrice,
              stopLoss: p.stopLoss,
              takeProfit: p.takeProfit,
              livePrice,
            }))}
            pendingOrders={(isDemoAccount ? demoPending.all : displayPendingOrders).map((o) => ({
              id: o.id,
              symbol: o.symbol,
              side: o.side,
              volume: o.volume,
              openPrice: o.openPrice,
              stopLoss: o.stopLoss,
              takeProfit: o.takeProfit,
            }))}
          />
        </div>
      ) : null}


      {/* Order-type chooser popover — MT5-style vertical list */}
      {orderTypeMenuOpen ? (
        <div
          className="absolute inset-x-2 bottom-[3.5rem] z-40 rounded-2xl border border-white/10 bg-[#060c14]/97 p-0 shadow-[0_18px_48px_rgba(0,0,0,0.55)] backdrop-blur overflow-hidden"
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.06]">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-tos-dim">Execution type</p>
            <button
              type="button"
              onClick={() => setOrderTypeMenuOpen(false)}
              className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-tos-muted"
            >
              Close
            </button>
          </div>
          <div className="flex flex-col">
            {([
              { id: "market", label: "Buy" },
              { id: "market_sell", label: "Sell" },
              { id: "buy_limit", label: "Limit" },
              { id: "buy_stop", label: "Stop" },
              { id: "sell_stop", label: "Stop Limit" },
            ] as const).map((opt) => {
              const isActive = opt.id === "market"
                ? executionMode === "market" && pendingOrderSide === "buy"
                : opt.id === "market_sell"
                  ? executionMode === "market" && pendingOrderSide === "sell"
                  : pendingOrderType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (opt.id === "market" || opt.id === "market_sell") {
                      setPendingOrderType("market");
                      setExecutionMode("market");
                      setPendingOrderVisible(false);
                      setPendingOrderSide(opt.id === "market" ? "buy" : "sell");
                    } else {
                      setPendingOrderType(opt.id === "buy_limit" ? (pendingOrderSide === "sell" ? "sell_limit" : "buy_limit") : opt.id === "buy_stop" ? (pendingOrderSide === "sell" ? "sell_stop" : "buy_stop") : opt.id);
                      const sideForType = pendingOrderSide;
                      const typeId: PendingOrderTicketType =
                        opt.id === "buy_limit"
                          ? sideForType === "sell"
                            ? "sell_limit"
                            : "buy_limit"
                          : opt.id === "buy_stop"
                            ? sideForType === "sell"
                              ? "sell_stop"
                              : "buy_stop"
                            : opt.id;
                      showPendingTradePlan(sideForType, typeId);
                    }
                    setOrderTypeMenuOpen(false);
                    vibrate("light"); playSound("tap");
                  }}
                  className={`flex items-center gap-3 border-b border-white/[0.06] px-3 py-2.5 text-left text-[14px] ${
                    isActive ? "font-bold text-white" : "font-medium text-white/70"
                  }`}
                >
                  {isActive ? <span className="text-[14px]">✓</span> : <span className="w-[14px]" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Lot quick picker — MT5-style vertical scroll list */}
      {lotMenuOpen ? (
        <>
          <button
            type="button"
            className="absolute inset-0 z-30 bg-black/40"
            aria-label="Close volume picker"
            onClick={() => setLotMenuOpen(false)}
          />
        <div
          className="absolute inset-x-4 bottom-[3rem] z-40 overflow-hidden rounded-2xl border border-white/10 shadow-[0_18px_48px_rgba(0,0,0,0.6)] backdrop-blur-xl"
          style={{ background: "linear-gradient(180deg, rgba(12,16,24,0.97) 0%, rgba(6,8,12,0.98) 100%)" }}
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-2">
            <p className="text-[15px] font-bold text-white">Volume</p>
            <button
              type="button"
              onClick={() => setLotMenuOpen(false)}
              className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-tos-muted"
            >
              Close
            </button>
          </div>
          <div className="border-b border-white/[0.06] px-3 py-2">
            <label className="text-[10px] font-medium uppercase tracking-wider text-white/35">
              Type lot size
            </label>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={lotVolumeDraft}
                onChange={(e) => setLotVolumeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const v = parseFloat(lotVolumeDraft.replace(",", "."));
                    if (Number.isFinite(v) && v >= 0.01) {
                      setTradeVolume(v < 1 ? v.toFixed(2) : v.toFixed(2));
                      setLotMenuOpen(false);
                      vibrate("light");
                    }
                  }
                }}
                className="flex-1 rounded-lg border border-white/10 bg-[#0c0c0f] px-2.5 py-2 font-mono text-[14px] text-white outline-none"
                placeholder="0.10"
              />
              <button
                type="button"
                onClick={() => {
                  const v = parseFloat(lotVolumeDraft.replace(",", "."));
                  if (!Number.isFinite(v) || v < 0.01) return;
                  setTradeVolume(v < 1 ? v.toFixed(2) : v.toFixed(2));
                  setLotMenuOpen(false);
                  vibrate("light");
                }}
                className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 text-[11px] font-semibold text-cyan-200"
              >
                Apply
              </button>
            </div>
          </div>
          {/* Vertical scroll list */}
          <div className="max-h-[220px] overflow-y-auto overscroll-contain px-3" style={{ scrollSnapType: "y mandatory" }}>
            {[0.01, 0.02, 0.05, 0.10, 0.20, 0.30, 0.40, 0.50, 0.60, 0.70, 0.80, 0.90, 1.00, 1.10, 1.20, 1.30, 1.50, 2.00, 3.00, 5.00, 10.00].map((v) => {
              const txt = v < 1 ? v.toFixed(2) : v >= 10 ? v.toFixed(1).replace(/\.0$/, "") : v.toFixed(2);
              const isActive = Math.abs(parseFloat(tradeVolume) - v) < 0.001;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setTradeVolume(txt);
                    setLotMenuOpen(false);
                    vibrate("light");
                  }}
                  className="flex w-full items-center justify-center py-2 font-mono transition-colors"
                  style={{ scrollSnapAlign: "center" }}
                >
                  <span className={isActive
                    ? "rounded-xl bg-white/[0.08] px-8 py-1.5 text-[18px] font-bold text-white"
                    : "text-[16px] font-medium text-white/35"
                  }>{txt}</span>
                </button>
              );
            })}
          </div>
          {/* Bottom increment buttons — MT5 style: -1.00  -0.10 | +0.10  +1.00 */}
          <div className="flex items-center border-t border-white/[0.06] px-2 py-2">
            {[
              { step: -1, label: "-1.00", color: "text-[#E13947]" },
              { step: -0.1, label: "-0.10", color: "text-[#E13947]" },
            ].map(({ step, label, color }) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  const cur = parseFloat(tradeVolume) || 0;
                  const next = Math.max(0.01, +(cur + step).toFixed(2));
                  setTradeVolume(next < 1 ? next.toFixed(2) : next.toFixed(2));
                  vibrate("light");
                }}
                className={`flex-1 py-1.5 text-center font-mono text-[14px] font-bold ${color} active:opacity-60`}
              >
                {label}
              </button>
            ))}
            <div className="mx-2 h-5 w-px bg-white/[0.08]" />
            {[
              { step: 0.1, label: "+0.10", color: "text-[#4ECBA0]" },
              { step: 1, label: "+1.00", color: "text-[#4ECBA0]" },
            ].map(({ step, label, color }) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  const cur = parseFloat(tradeVolume) || 0;
                  const next = Math.max(0.01, +(cur + step).toFixed(2));
                  setTradeVolume(next < 1 ? next.toFixed(2) : next.toFixed(2));
                  vibrate("light");
                }}
                className={`flex-1 py-1.5 text-center font-mono text-[14px] font-bold ${color} active:opacity-60`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        </>
      ) : null}

      {/* Slide-out drawers: anchored to the top of the chart frame so the
          chart canvas itself never reflows when the trader toggles them.
          Both panels close each other so only one is visible at a time. */}
      <ChartOrderBookDrawer
        open={orderBookOpen}
        onClose={() => setOrderBookOpen(false)}
        symbol={data.brokerSymbol}
        digits={priceDigitsForSymbol(data.brokerSymbol)}
        livePrice={livePrice}
        bid={liveBid}
        ask={liveAsk}
      />

      <ChartNewsDrawer
        open={newsOpen}
        onClose={() => setNewsOpen(false)}
        symbol={data.symbol}
      />

      {/* Standalone alert fired toast */}
      {firedAlert ? (
        <TosNotice
          accent="emerald"
          className="pointer-events-auto absolute left-1/2 top-16 z-50 max-w-[88%] -translate-x-1/2"
          title={`Alert · ${firedAlert.message}`}
          body={firedAlert.pushed ? "Push delivered" : "Delivered in-app"}
          onDismiss={() => setFiredAlert(null)}
        />
      ) : null}

      {/* Trade toast — demo / live confirm + soft errors */}
      {tradeToast ? (
        <TosNotice
          accent={
            ({
              demo: "cyan",
              live: "emerald",
              error: "rose",
              info: "amber",
            } satisfies Record<typeof tradeToast.kind, TosNoticeAccent>)[tradeToast.kind]
          }
          className="pointer-events-auto absolute left-1/2 bottom-[8.5rem] z-[60] max-w-[88%] -translate-x-1/2"
          title={tradeToast.title}
          body={tradeToast.body}
          action={
            tradeToast.kind === "info" ? (
              <Link
                href="/settings"
                className="rounded-full border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold text-white/85"
                onClick={() => setTradeToast(null)}
              >
                Settings
              </Link>
            ) : undefined
          }
          onDismiss={() => setTradeToast(null)}
        />
      ) : null}

      {/* Demo mode indicator — always visible on demo account */}
      {isDemoAccount ? (
        <div className="pointer-events-none absolute left-3 top-[4.25rem] z-30">
          <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-cyan-200/90">
            Demo · paper
          </span>
        </div>
      ) : null}

      {/* Demo positions chip — visible only on demo, only when there's
          something to track. Tap → close all (paper). */}
      {isDemoAccount && demoBook.forSymbol.length > 0 ? (
        <button
          type="button"
          onClick={() => {
            // Close most-recent demo position to keep the gesture simple.
            const newest = demoBook.forSymbol[0];
            if (newest) demoBook.close(newest.id);
          }}
          className="absolute left-1/2 top-12 z-30 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#0c0c0c]/92 px-2.5 py-1 text-[10px] font-semibold text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur hover:bg-emerald-300/12"
          aria-label="Close most recent demo position"
        >
          <span className="rounded-full bg-white/[0.10] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-white/90">
            DEMO
          </span>
          <span>
            {demoBook.forSymbol.length} open ·{" "}
            <span
              className={`font-mono ${
                demoBook.pnlOnSymbol >= 0 ? "text-white/80" : "text-rose-300"
              }`}
            >
              {demoBook.pnlOnSymbol >= 0 ? "+" : ""}
              {demoBook.pnlOnSymbol.toFixed(2)} $
            </span>
          </span>
          <span className="text-[9px] text-white/50">tap to close</span>
        </button>
      ) : null}

      {/* Final-confirm modal for live broker orders */}
      <ChartOrderConfirm
        open={orderConfirmInput != null}
        input={orderConfirmInput}
        status={orderConfirmStatus}
        onCancel={() => {
          setOrderConfirmInput(null);
          setOrderConfirmStatus({ kind: "idle" });
        }}
        onConfirm={sendLiveConfirmedOrder}
      />

      {isFullscreen ? (
        <>
          <ChartLandscapeDockHandle
            onOpen={() => setLandscapeDockOpen(true)}
            bottomOffset={oneClickVisible ? "2.85rem" : undefined}
          />
          <ChartLandscapeDrawer
            open={landscapeDockOpen}
            onClose={() => setLandscapeDockOpen(false)}
            orderBookOpen={orderBookOpen}
            newsOpen={newsOpen}
            oneClickActive={oneClickVisible && executionMode === "market"}
            pendingActive={executionMode === "pending" && pendingOrderVisible}
            onDepth={() => (orderBookOpen ? setOrderBookOpen(false) : openOrderBook())}
            onNews={() => (newsOpen ? setNewsOpen(false) : openNews())}
            onOneClick={toggleOneClickTrade}
            onPending={togglePendingTrade}
            onTools={() => setToolRailOpen(true)}
          />
        </>
      ) : null}



      {/* ── Alles wat onder de chart hangt, als één stapel ──────────────
          Volgorde en ruimtereservering staan in ChartBottomDock. Hier
          staan alleen nog de balken zelf, niet meer waar ze landen. */}
      <ChartBottomDock
        inFlow={isFullscreen}
        squawk={!isFullscreen && !isTabletLayout ? <SquawkBar /> : null}
        pnl={
          <ChartPnlBar
            posities={overlays}
            onSlAlles={(p) => zetOpAlles(p, "sl")}
            onTpAlles={(p) => zetOpAlles(p, "tp")}
          />
        }
        execution={
          <>
          {/* ─── MT5-style execution bar (market) + landscape pending inline ─── */}
          {oneClickVisible && (executionMode === "market" || (executionMode === "pending" && isFullscreen)) ? (
          <div
            className={
              // Altijd in de flow van de dock. De keuze tussen zweven en
              // meelopen zat hier, terwijl alleen de dock weet wat er nog
              // meer onder de chart hangt -- die beslist het nu voor de
              // hele stapel tegelijk.
              `shrink-0 tos-chart-exec-overlay border-t border-white/[0.08] shadow-[0_-18px_48px_rgba(0,0,0,0.55)] backdrop-blur-xl ${
                isFullscreen ? "chart-immersive-exec" : ""
              }`
            }
            style={{
              background: "linear-gradient(180deg, #0e1014 0%, #060608 100%)",
              paddingBottom: "0.35rem",
            }}
          >
            <div className="flex justify-center pt-1 pb-0.5">
              <button
                type="button"
                className="h-1.5 w-12 rounded-full bg-white/20 active:bg-white/35"
                aria-label="Swipe down to close execution bar"
                onPointerDown={(e) => {
                  executionSwipeStartYRef.current = e.clientY;
                }}
                onPointerUp={(e) => {
                  const startY = executionSwipeStartYRef.current;
                  executionSwipeStartYRef.current = null;
                  if (startY == null) return;
                  if (e.clientY - startY > 44) {
                    dismissExecutionBar();
                  }
                }}
                onPointerCancel={() => {
                  executionSwipeStartYRef.current = null;
                }}
              />
            </div>
            {hasSlTpDrafts && !slTpModifyPref.enabled ? (
              <div className="px-2 pb-1.5">
                <button
                  type="button"
                  onClick={triggerSlTpConfirm}
                  className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-400/12 text-[11px] font-semibold uppercase tracking-[0.08em] text-cyan-200 active:scale-[0.995]"
                  aria-label="Confirm SL and TP changes"
                  title="Confirm SL/TP changes"
                >
                  <ArrowRight className="h-4 w-4" />
                  Confirm active SL/TP {slTpDraftCount > 1 ? `(${slTpDraftCount} drafts)` : ""}
                </button>
              </div>
            ) : null}
            {executionMode === "pending" && isFullscreen ? (
              /* ── Pending-order bar: → submit | "Buy Limit 0.01" | SL | TP | ↕ type ── */
              <div className="flex h-[2.75rem] items-center gap-0 px-0">
                {/* Submit arrow — rounded pill */}
                <button
                  type="button"
                  onClick={() => { vibrate("medium"); playSound("chime"); handleSendCurrentPlan(); }}
                  className="ml-2 flex h-8 w-8 items-center justify-center rounded-full text-white active:scale-95"
                  style={{
                    background: pendingOrderSide === "buy"
                      ? "linear-gradient(180deg, #14a0b5 0%, #0a5e6c 100%)"
                      : "linear-gradient(180deg, #d42a36 0%, #8a1522 100%)",
                    boxShadow: pendingOrderSide === "buy"
                      ? "0 0 14px rgba(20,160,181,0.3), inset 0 1px 0 rgba(255,255,255,0.18)"
                      : "0 0 14px rgba(212,42,54,0.3), inset 0 1px 0 rgba(255,255,255,0.18)",
                  }}
                  aria-label={`Place ${orderTypeLabel(pendingOrderType)}`}
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
                {/* Order label + volume — center (volume tappable → opens lot picker) */}
                <div className="flex min-w-0 flex-1 items-center justify-center gap-2 text-[13px] font-bold">
                  <span className={pendingOrderSide === "buy" ? "text-[#1A729E]" : "text-[#E13947]"}>{orderTypeLabel(pendingOrderType)}</span>
                  <button
                    type="button"
                    onClick={() => { setLotMenuOpen((v) => !v); vibrate("light"); }}
                    className="flex items-center gap-0.5 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-white/90 active:bg-white/[0.08]"
                  >
                    {tradeVolume}
                    <ChevronDown className="ml-0.5 h-2.5 w-2.5 text-white/40" />
                  </button>
                </div>
                {/* SL toggle */}
                <button
                  type="button"
                  onClick={() => {
                    const entry = pendingOrderPrice ?? livePrice ?? data.lastPrice;
                    if (entry == null || !Number.isFinite(entry)) return;
                    const distance = draggablePlanDistance(data.candles, entry);
                    setPendingStopLossPrice((prev) =>
                      prev == null ? (pendingOrderSide === "buy" ? entry - distance : entry + distance) : null,
                    );
                    setPendingOrderVisible(true);
                    vibrate("light"); playSound("tap");
                  }}
                  className="flex h-full w-12 items-center justify-center"
                  aria-label="Toggle stop loss"
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[9px] font-black transition-colors ${
                    pendingStopLossPrice != null
                      ? "border-[#E13947] bg-[#E13947]/15 text-[#E13947]"
                      : "border-white/15 text-white/25"
                  }`}>SL</span>
                </button>
                {/* TP toggle */}
                <button
                  type="button"
                  onClick={() => {
                    const entry = pendingOrderPrice ?? livePrice ?? data.lastPrice;
                    if (entry == null || !Number.isFinite(entry)) return;
                    const distance = draggablePlanDistance(data.candles, entry);
                    setPendingTakeProfitPrice((prev) =>
                      prev == null ? (pendingOrderSide === "buy" ? entry + distance * 1.6 : entry - distance * 1.6) : null,
                    );
                    setPendingOrderVisible(true);
                    vibrate("light"); playSound("tap");
                  }}
                  className="flex h-full w-12 items-center justify-center"
                  aria-label="Toggle take profit"
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[9px] font-black transition-colors ${
                    pendingTakeProfitPrice != null
                      ? "border-[#4ECBA0] bg-[#4ECBA0]/15 text-[#4ECBA0]"
                      : "border-white/15 text-white/25"
                  }`}>TP</span>
                </button>
                {/* Order-type picker */}
                <button
                  type="button"
                  onClick={() => { setOrderTypeMenuOpen((v) => !v); vibrate("light"); }}
                  className="flex h-full w-11 items-center justify-center"
                  aria-label="Change order type"
                >
                  <ChevronUp className="h-4 w-4 text-white/40" />
                </button>
              </div>
            ) : (
              /* ── Market one-click bar: SELL [price] | [lots] | BUY [price] ── */
              <div className="flex h-[2.75rem] items-stretch gap-px" style={{ background: "#000" }}>
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center justify-between px-3 active:brightness-110"
                  style={{
                    background: "linear-gradient(180deg, #d42a36 0%, #a01d28 50%, #6e1018 100%)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.15), inset 0 -1px 0 rgba(0,0,0,0.5), 0 0 20px rgba(212,42,54,0.2)",
                  }}
                  onClick={() => {
                    setPendingOrderSide("sell");
                    setExecutionMode("market");
                    setPendingOrderType("market");
                    setPendingOrderVisible(false);
                    vibrate("heavy"); playSound("chime");
                    handleSendCurrentPlan({ side: "sell", orderType: "market", entryPrice: null });
                  }}
                  aria-label="Sell market"
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-white/90">Sell</span>
                  <span className="font-mono text-[16px] font-bold text-white" style={{ textShadow: "0 1px 4px rgba(0,0,0,0.7), 0 0 10px rgba(212,42,54,0.35)" }}>{lastPriceText}</span>
                </button>
                <button
                  type="button"
                  className="flex w-14 flex-col items-center justify-center text-white active:bg-white/[0.06]"
                  style={{ background: "linear-gradient(180deg, #0c0e14 0%, #060608 100%)" }}
                  onClick={() => { setLotMenuOpen((v) => !v); vibrate("light"); }}
                  aria-label="Choose lot size"
                >
                  <ChevronDown className="h-2.5 w-2.5 text-white/40" />
                  <span className="font-mono text-[13px] font-bold">{tradeVolume}</span>
                  <ChevronUp className="h-2.5 w-2.5 text-white/40" />
                </button>
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center justify-between px-3 active:brightness-110"
                  style={{
                    background: "linear-gradient(180deg, #14a0b5 0%, #0d7080 50%, #084d5c 100%)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.15), inset 0 -1px 0 rgba(0,0,0,0.5), 0 0 20px rgba(20,160,181,0.2)",
                  }}
                  onClick={() => {
                    setPendingOrderSide("buy");
                    setExecutionMode("market");
                    setPendingOrderType("market");
                    setPendingOrderVisible(false);
                    vibrate("heavy"); playSound("chime");
                    handleSendCurrentPlan({ side: "buy", orderType: "market", entryPrice: null });
                  }}
                  aria-label="Buy market"
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-white/90">Buy</span>
                  <span className="font-mono text-[16px] font-bold text-white" style={{ textShadow: "0 1px 4px rgba(0,0,0,0.7), 0 0 10px rgba(20,160,181,0.35)" }}>{lastPriceText}</span>
                </button>
              </div>
            )}
          </div>
          ) : null}
          {oneClickVisible && executionMode === "pending" && pendingOrderVisible && !isFullscreen ? (
            <ChartPendingOrderSheet
              themeKey={chartThemeKey}
              symbol={data.brokerSymbol}
              orderLabel={orderTypeLabel(pendingOrderType)}
              side={pendingOrderSide}
              volume={tradeVolume}
              price={pendingOrderPrice}
              stopLoss={pendingStopLossPrice}
              takeProfit={pendingTakeProfitPrice}
              expanded={pendingSheetExpanded}
              onToggleExpand={() => {
                setPendingSheetExpanded((v) => !v);
                vibrate("light");
              }}
              onDismiss={() => {
                dismissExecutionBar();
              }}
              onSubmit={() => {
                vibrate("medium");
                playSound("chime");
                handleSendCurrentPlan();
              }}
              onOpenLot={() => {
                setLotMenuOpen((v) => !v);
                vibrate("light");
              }}
              onOpenType={() => {
                setOrderTypeMenuOpen((v) => !v);
                vibrate("light");
              }}
              onToggleSl={() => {
                const entry = pendingOrderPrice ?? livePrice ?? data.lastPrice;
                if (entry == null || !Number.isFinite(entry)) return;
                const distance = draggablePlanDistance(data.candles, entry);
                setPendingStopLossPrice((prev) =>
                  prev == null ? (pendingOrderSide === "buy" ? entry - distance : entry + distance) : null,
                );
                vibrate("light");
                playSound("tap");
              }}
              onToggleTp={() => {
                const entry = pendingOrderPrice ?? livePrice ?? data.lastPrice;
                if (entry == null || !Number.isFinite(entry)) return;
                const distance = draggablePlanDistance(data.candles, entry);
                setPendingTakeProfitPrice((prev) =>
                  prev == null ? (pendingOrderSide === "buy" ? entry + distance * 1.6 : entry - distance * 1.6) : null,
                );
                vibrate("light");
                playSound("tap");
              }}
              onPriceChange={(next) => {
                handlePendingEntryPriceChange(next);
              }}
              onSlChange={setPendingStopLossPrice}
              onTpChange={setPendingTakeProfitPrice}
            />
          ) : null}
          </>
        }
      />

    </div>
  );
}

function orderTypeLabel(t: "market" | "buy_limit" | "sell_limit" | "buy_stop" | "sell_stop"): string {
  switch (t) {
    case "market":
      return "Market";
    case "buy_limit":
      return "Buy Limit";
    case "sell_limit":
      return "Sell Limit";
    case "buy_stop":
      return "Buy Stop";
    case "sell_stop":
      return "Sell Stop";
  }
}
