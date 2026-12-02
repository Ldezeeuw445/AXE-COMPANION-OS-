import Link from "next/link";
import { CalendarDays, Gauge, Newspaper, Sparkles } from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { Badge } from "@/components/ui/Badge";
import { AxeTopBarInjector } from "@/components/axe/AxeTopBarInjector";
import { SymbolDropdown } from "@/components/market/SymbolDropdown";
import { EarningsCalendarPanel } from "@/components/market/EarningsCalendarPanel";
import { type AxeToolbarSection } from "@/components/axe/AxeContextToolbar";
import { LiveStatusReporter } from "@/components/shell/LiveStatusReporter";
import { listWatchlistItems } from "@/app/(app)/settings/actions";
import { buildMarketContext } from "@/lib/market/marketContextService";
import { FINANCE_CALENDAR_ATTRIBUTION_URL, formatSurprise } from "@/lib/market/sharedEconCalendar";
import { readActiveSessionCookie } from "@/lib/session/readActiveSession.server";
import { ActiveSessionSeed } from "@/components/session/ActiveSessionSeed";
import type {
  EconomicEvent,
  FearGreedReading,
  MacroSnapshot,
  NewsItem,
} from "@/lib/market/marketTypes";

const DEFAULT_SYMBOL = "XAUUSD";

function chatQ(text: string): string {
  return `/chat?q=${encodeURIComponent(text)}`;
}

type PageProps = {
  searchParams: Promise<{ symbol?: string }>;
};

export default async function MarketContextPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const requestedSymbol = (sp.symbol ?? "").trim().toUpperCase();
  const [watchlist, session] = await Promise.all([
    listWatchlistItems().then((items) => items.map((w) => w.symbol)),
    readActiveSessionCookie(),
  ]);
  const symbol = requestedSymbol || session.symbol || watchlist[0]?.toUpperCase() || DEFAULT_SYMBOL;

  const ctx = await buildMarketContext({ symbol, watchlist });
  const macroPoints = ctx.macro?.points.filter((point) => point.value != null) ?? [];
  const macroReady = macroPoints.length > 0;
  const calendarReady = ctx.events.length > 0;
  const newsReady = ctx.news.length > 0;
  const sentimentReady = ctx.fearGreed != null;
  const contentReady = macroReady || calendarReady || newsReady || sentimentReady;
  const liveProviderCount = [macroReady, newsReady, calendarReady, sentimentReady].filter(Boolean).length;


  const toolbarSections: AxeToolbarSection[] = [
    {
      id: "ask-axe",
      title: "Ask AXE",
      items: [
        {
          id: "macro",
          label: "Macro risk today",
          description: `${symbol} — rates, DXY proxy, CPI/NFP map`,
          href: chatQ(
            `[AXE · macro]\nWalk me through today's macro risk on ${symbol}: rates, yields, DXY proxy and the gold/USD axis. Anchor it on my active pair.`,
          ),
        },
        {
          id: "news",
          label: "What moved price?",
          description: `${symbol} headlines → trading impact`,
          href: chatQ(
            `[AXE · news]\nSummarize the most market-moving headlines for ${symbol} today. Tie them back to my open positions if any.`,
          ),
        },
      ],
    },
    {
      id: "actions",
      title: "Actions",
      items: [
        {
          id: "chart",
          label: "Open chart",
          description: `Chart ${symbol}`,
          href: `/chart?symbol=${encodeURIComponent(symbol)}`,
        },
        {
          id: "alert",
          label: "Create alert",
          description: "Price, news, macro",
          href: `/alerts?symbol=${encodeURIComponent(symbol)}`,
        },
      ],
    },
  ];

  const hasFred = ctx.providers.find((p) => p.id === "fred")?.state === "live";
  const hasCalendarFeed =
    calendarReady ||
    ctx.providers.some((p) => (p.id === "finnhub" || p.id === "forexFactory") && p.state === "live");
  const fromFinanceCalendar = ctx.events.some((e) => e.provider === "financeCalendar");
  return (
    <div className="axe-stagger-enter flex flex-col gap-4 pb-6">
      <ActiveSessionSeed symbol={symbol} lastTab="markets" />
      {/* Mobile top bar: the AXE wordmark in the centre carries the
          single live indicator now, fed by `LiveStatusReporter` below.
          We deliberately no longer inject a "LIVE" pill in the centre
          slot — that duplicated the dot pulsing next to AXE. */}
      <AxeTopBarInjector
        title="Market"
        subtitle={`${symbol} context`}
        sections={toolbarSections}
      />
      <LiveStatusReporter
        liveCount={liveProviderCount}
        totalCount={4}
        label="Market"
        allLiveOverride={contentReady ? liveProviderCount === 4 : null}
        severity={contentReady ? (liveProviderCount === 4 ? "fresh" : "degraded") : "inactive"}
        reason={contentReady ? `${liveProviderCount}/4 AXE market sections have data.` : "Market context is warming or not configured."}
        scope="market"
      />

      <SymbolDropdown symbols={ctx.symbols} current={symbol} />


      {/* Macro */}
      <SourceBadge label="AXE Macro" ready={macroReady} configured={hasFred} description="FRED macro observations" />
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-tos-dim">Macro snapshot</h2>
          <span className="text-[10px] text-tos-dim">
            {macroReady ? "AXE Macro · fresh" : hasFred ? "AXE Macro · warming" : "AXE Macro · not configured"}
          </span>
        </div>
        {macroReady ? (
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {macroPoints.map((p) => (
              <MacroPoint key={p.seriesId} point={p} />
            ))}
          </ul>
        ) : (
          <div className="mt-3 rounded-xl border border-white/[0.06] bg-[#0a0a0d]/90 px-3 py-3">
            <p className="text-sm font-medium text-tos-text">
              {hasFred ? "AXE Macro is warming" : "AXE Macro is not configured"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-tos-muted">
              {hasFred
                ? "No macro observations are available for this symbol yet. AXE will not render empty metric cards as live data."
                : "No server-side macro source is active for this deployment."}
            </p>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <Link
            href={chatQ(
              `[AXE · macro]\nWalk me through today's macro risk on ${symbol}: rates, yields, DXY proxy and the gold/USD axis. Anchor it on my active pair.`,
            )}
            className="rounded-lg border border-white/[0.10] bg-white/[0.05] px-3 py-1.5 font-semibold text-white/90 hover:bg-white/[0.08]"
          >
            Ask AXE about macro
          </Link>
        </div>
      </GlassPanel>

      {/* Sentiment */}
      <SourceBadge
        label="AXE Sentiment"
        ready={ctx.fearGreed != null}
        configured={ctx.providers.find((p) => p.id === "alternativeMe")?.state === "live"}
        description="Crypto Fear & Greed via the shared intel-proxy (Alternative.me)"
      />
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="h-3.5 w-3.5 text-white/60" aria-hidden />
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-tos-dim">
              Crypto Fear &amp; Greed
            </h2>
          </div>
          <span className="text-[10px] text-tos-dim">
            {ctx.fearGreed ? `As of ${formatFearGreedDate(ctx.fearGreed.asOf)}` : "Sentiment unavailable"}
          </span>
        </div>
        {ctx.fearGreed ? (
          <div className="mt-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-3xl font-semibold text-tos-text">
                {ctx.fearGreed.value}
              </span>
              <FearGreedBandBadge band={ctx.fearGreed.band} />
            </div>
            {/* Meter: the real value on a 0–100 track, extremes tinted. */}
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]"
              role="img"
              aria-label={`Fear and Greed index ${ctx.fearGreed.value} out of 100, ${ctx.fearGreed.band}`}
            >
              <div
                className={`h-full rounded-full ${
                  ctx.fearGreed.band === "Extreme Fear" || ctx.fearGreed.band === "Fear"
                    ? "bg-rose-400/80"
                    : ctx.fearGreed.band === "Extreme Greed" || ctx.fearGreed.band === "Greed"
                      ? "bg-emerald-400/80"
                      : "bg-white/40"
                }`}
                style={{ width: `${ctx.fearGreed.value}%` }}
              />
            </div>
            <p className="mt-2 text-[10px] text-tos-dim">
              {ctx.fearGreed.attribution} ·{" "}
              <a
                href="https://alternative.me/crypto/fear-and-greed-index/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-tos-text"
              >
                methodology
              </a>
            </p>
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-white/[0.06] bg-[#0a0a0d]/90 px-3 py-3">
            <p className="text-sm font-medium text-tos-text">Fear &amp; Greed did not answer</p>
            <p className="mt-1 text-xs leading-relaxed text-tos-muted">
              {ctx.fearGreedError
                ? `Reason: ${ctx.fearGreedError}. AXE shows the reason instead of a made-up number.`
                : "The sentiment feed is warming or not configured."}
            </p>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <Link
            href={chatQ(
              `[AXE · sentiment]\nCrypto Fear & Greed is at ${ctx.fearGreed ? `${ctx.fearGreed.value} (${ctx.fearGreed.band})` : "unavailable right now"}. What does that mean for risk appetite on my active pair and watchlist today?`,
            )}
            className="rounded-lg border border-white/[0.10] bg-white/[0.05] px-3 py-1.5 font-semibold text-white/90 hover:bg-white/[0.08]"
          >
            Ask AXE about sentiment
          </Link>
        </div>
      </GlassPanel>

      {/* Calendar */}
      <SourceBadge label="AXE Calendar" ready={calendarReady} configured={hasCalendarFeed} description="Impact-rated economic events" />
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-3.5 w-3.5 text-white/60" aria-hidden />
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-tos-dim">
              Upcoming events (5d)
            </h2>
          </div>
          <span className="text-[10px] text-tos-dim">
            {ctx.events.length > 0 ? `${ctx.events.length} events` : "Calendar inactive"}
          </span>
        </div>
        {ctx.events.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {ctx.events.slice(0, 8).map((e) => (
              <EventRow key={e.id} event={e} />
            ))}
          </ul>
        ) : null}
        {ctx.events.length > 0 && fromFinanceCalendar ? (
          <p className="mt-2 text-[10px] text-tos-dim">
            Economic data:{" "}
            <a href={FINANCE_CALENDAR_ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-tos-text">
              FinanceCalendar.com
            </a>
          </p>
        ) : null}
        {ctx.events.length > 0 ? null : (
          <div className="mt-2 rounded-xl border border-white/[0.06] bg-[#0a0a0d]/90 px-3 py-3">
            <p className="text-sm font-medium text-tos-text">
              {hasCalendarFeed ? "No high-impact events in the next 5 days" : "AXE Calendar is warming"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-tos-muted">
              {hasCalendarFeed
                ? "The calendar feed is live — there are simply no scheduled releases in this window for your filter set."
                : "Economic calendar providers are still starting. Finnhub premium calendar is optional; the free Forex Factory feed is used when Finnhub is unavailable."}
            </p>
          </div>
        )}
      </GlassPanel>

      {/* Earnings */}
      <EarningsCalendarPanel />

      {/* News */}
      <SourceBadge label="AXE News" ready={newsReady} configured={ctx.providers.some((p) => ["perigon", "polygon", "finnhub", "eodhd"].includes(p.id) && p.state === "live")} description="Server-side news feeds" />
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Newspaper className="h-3.5 w-3.5 text-white/60" aria-hidden />
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-tos-dim">Headlines</h2>
          </div>
          <span className="text-[10px] text-tos-dim">
            {newsReady ? "AXE Market Data · fresh" : "AXE Market Data · warming"}
          </span>
        </div>
        {ctx.news.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {ctx.news.slice(0, 8).map((n) => (
              <NewsRow key={n.id} item={n} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-tos-muted">
            No headlines came back for {symbol} just now. AXE Market Data will keep using the configured server-side feeds
            and safe fallback cache.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <Link
            href={chatQ(
              `[AXE · news]\nSummarize the most market-moving headlines for ${symbol} today. Tie them back to my open positions if any.`,
            )}
            className="rounded-lg border border-white/[0.10] bg-white/[0.05] px-3 py-1.5 font-semibold text-white/90 hover:bg-white/[0.08]"
          >
            <Sparkles className="mr-1 inline h-3 w-3" aria-hidden />
            Ask AXE about news
          </Link>
          <Link
            href="/alerts"
            className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 font-semibold text-tos-muted hover:bg-white/[0.08]"
          >
            Create news alert
          </Link>
        </div>
      </GlassPanel>

      <p className="px-1 text-[10px] leading-relaxed text-tos-dim">
        AXE Market Data blends macro, news and the economic calendar with your active pair, watchlist
        and open positions. Nothing here is fabricated — expanded technical details report their own state.
      </p>
    </div>
  );
}

/* ── Source badge — placed above each section ─────────────────────── */
function SourceBadge({
  label,
  ready,
  configured,
  description,
}: {
  label: string;
  ready: boolean;
  configured: boolean;
  description: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
          ready
            ? "border-white/[0.10] bg-white/[0.05] text-white/90"
            : configured
              ? "border-amber-400/25 bg-amber-400/[0.06] text-amber-100/90"
              : "border-white/12 bg-white/[0.04] text-tos-dim"
        }`}
        title={description}
      >
        {label}
        {ready ? " · fresh" : configured ? " · warming" : " · off"}
      </span>
    </div>
  );
}



function MacroPoint({ point }: { point: MacroSnapshot["points"][number] }) {
  const formatted =
    point.value == null
      ? "—"
      : point.units === "%"
        ? `${point.value.toFixed(2)}%`
        : Math.abs(point.value) >= 1000
          ? point.value.toLocaleString()
          : point.value.toFixed(2);
  return (
    <li className="flex flex-col gap-0.5">
      <span className="text-[10px] uppercase tracking-wider text-tos-dim">{point.label}</span>
      <span className="font-mono text-sm text-tos-text">{formatted}</span>
      {point.observedAt ? (
        <span className="text-[9.5px] text-tos-dim/85">{point.observedAt}</span>
      ) : null}
    </li>
  );
}

function EventRow({ event }: { event: EconomicEvent }) {
  const ts = new Date(event.startsAt);
  const date = ts.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  // Released figure first (Finance Calendar), then consensus / prior; nothing invented.
  const surprise = event.actual != null ? formatSurprise(event.surprise) : null;
  const figures = [
    event.actual != null && event.actual !== "" ? `act ${event.actual}${surprise ? ` (${surprise})` : ""}` : null,
    event.forecast != null && event.forecast !== "" ? `cons ${event.forecast}` : null,
    event.previous != null && event.previous !== "" ? `prev ${event.previous}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="flex items-baseline gap-3 rounded-lg border border-white/[0.05] bg-[#0a0a0d]/90 px-3 py-2">
      <span className="font-mono text-[10px] uppercase tracking-wider text-tos-dim">{date}</span>
      <span className="min-w-0 flex-1 text-xs text-tos-text">
        <span className="font-medium">{event.title}</span>
        {event.currency ? (
          <span className="ml-2 font-mono text-[10px] text-tos-dim">{event.currency}</span>
        ) : null}
        {figures ? <span className="ml-2 font-mono text-[10px] text-tos-dim">{figures}</span> : null}
      </span>
      <ImpactBadge impact={event.impact} />
    </li>
  );
}

function ImpactBadge({ impact }: { impact: EconomicEvent["impact"] }) {
  const map: Record<EconomicEvent["impact"], { label: string; className: string }> = {
    high: { label: "High", className: "border-rose-400/35 bg-rose-400/10 text-rose-200/95" },
    medium: { label: "Med", className: "border-amber-400/30 bg-amber-400/10 text-amber-200/95" },
    low: { label: "Low", className: "border-white/12 bg-white/[0.04] text-tos-dim" },
    unknown: { label: "·", className: "border-white/12 bg-white/[0.04] text-tos-dim" },
  };
  const v = map[impact];
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${v.className}`}>
      {v.label}
    </span>
  );
}

function NewsRow({ item }: { item: NewsItem }) {  const date = item.publishedAt
    ? new Date(item.publishedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <li>
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex flex-col gap-0.5 rounded-lg border border-white/[0.05] bg-[#0a0a0d]/90 px-3 py-2 hover:border-white/[0.10]"
      >
        <span className="text-[12px] font-medium text-tos-text group-hover:text-white/90">{item.title}</span>
        <span className="flex flex-wrap items-baseline gap-2 text-[10px] text-tos-dim">
          <span title={item.source}>AXE Market Data</span>
          {date ? <span>· {date}</span> : null}
          {item.symbols && item.symbols.length > 0 ? (
            <span className="font-mono">· {item.symbols.slice(0, 3).join(", ")}</span>
          ) : null}
          {item.sentiment != null ? (
            <Badge variant={item.sentiment > 0.1 ? "long" : item.sentiment < -0.1 ? "short" : "neutral"}>
              {item.sentiment > 0.1 ? "Bullish" : item.sentiment < -0.1 ? "Bearish" : "Neutral"}
            </Badge>
          ) : null}
        </span>
      </a>
    </li>
  );
}

/** "2026-12-02T00:00:00.000Z" → "2 Dec 2026"; unparseable input shows as-is. */
function formatFearGreedDate(asOf: string): string {
  const d = new Date(asOf);
  if (Number.isNaN(d.getTime())) return asOf;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function FearGreedBandBadge({ band }: { band: FearGreedReading["band"] }) {  const map: Record<FearGreedReading["band"], string> = {
    "Extreme Fear": "border-rose-400/40 bg-rose-400/10 text-rose-200/95",
    Fear: "border-rose-400/30 bg-rose-400/[0.07] text-rose-200/90",
    Neutral: "border-white/12 bg-white/[0.04] text-tos-dim",
    Greed: "border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-200/90",
    "Extreme Greed": "border-emerald-400/40 bg-emerald-400/10 text-emerald-200/95",
  };
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${map[band]}`}>
      {band}
    </span>
  );
}
