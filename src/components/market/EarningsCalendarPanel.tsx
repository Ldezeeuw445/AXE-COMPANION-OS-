import { CalendarClock } from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  earningsHourLabel,
  rankUpcomingEarnings,
  type EarningsHour,
} from "@/lib/market/earningsCalendar";

type Row = {
  symbol: string;
  report_date: string;
  hour: EarningsHour;
  eps_estimate: number | null;
  revenue_estimate: number | null;
  fetched_at: string;
};

function formatRevenue(value: number | null): string | null {
  if (value == null) return null;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(0)}M`;
  return `$${value.toFixed(0)}`;
}

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * Upcoming earnings from `market_earnings_calendar` (Finnhub, synced every six
 * hours). Shows the largest names by Finnhub's revenue estimate. When the
 * table is empty the panel says so instead of showing anything made up.
 */
async function loadUpcomingEarnings(): Promise<{ upcoming: Row[]; failed: boolean; lastSync: string | null }> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { upcoming: [], failed: true, lastSync: null };
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const until = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("market_earnings_calendar")
    .select("symbol,report_date,hour,eps_estimate,revenue_estimate,fetched_at")
    .gte("report_date", today)
    .lte("report_date", until)
    .order("revenue_estimate", { ascending: false, nullsFirst: false })
    .limit(200);
  const rows = (data as Row[] | null) ?? [];
  const lastSync = rows.reduce<string | null>((max, r) => (max == null || r.fetched_at > max ? r.fetched_at : max), null);
  return { upcoming: rankUpcomingEarnings(rows, today, 12), failed: Boolean(error), lastSync };
}

export async function EarningsCalendarPanel() {
  const { upcoming, failed, lastSync } = await loadUpcomingEarnings();

  return (
    <GlassPanel className="p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-3.5 w-3.5 text-white/60" aria-hidden />
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-tos-dim">Earnings (7d)</h2>
        </div>
        <span className="text-[10px] text-tos-dim">
          {upcoming.length > 0 ? "Largest by revenue estimate · Finnhub" : "No earnings data"}
        </span>
      </div>

      {upcoming.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {upcoming.map((r) => {
            const revenue = formatRevenue(r.revenue_estimate);
            return (
              <li
                key={`${r.symbol}-${r.report_date}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0a0a0d]/90 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-tos-text">{r.symbol}</p>
                  <p className="text-[11px] text-tos-muted">
                    {formatDay(r.report_date)} · {earningsHourLabel(r.hour)}
                  </p>
                </div>
                <div className="shrink-0 text-right text-[11px] text-tos-muted">
                  {r.eps_estimate != null ? <p>EPS est. {r.eps_estimate.toFixed(2)}</p> : null}
                  {revenue ? <p>Rev. est. {revenue}</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-2 rounded-xl border border-white/[0.06] bg-[#0a0a0d]/90 px-3 py-3">
          <p className="text-sm font-medium text-tos-text">
            {failed ? "Earnings calendar could not be read" : "No earnings in the next 7 days yet"}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-tos-muted">
            {failed
              ? "The earnings table did not answer. The rest of this page is unaffected."
              : "The earnings sync runs every six hours from Finnhub. Nothing is shown until it has stored real rows."}
          </p>
        </div>
      )}
      {lastSync ? (
        <p className="mt-2 text-[10px] text-tos-dim">
          Last synced {new Date(lastSync).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })} UTC
        </p>
      ) : null}
    </GlassPanel>
  );
}
