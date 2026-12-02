/**
 * Earnings calendar from Finnhub `/calendar/earnings`.
 *
 * Dependency-free so it can be unit-tested with tsx. The cron
 * (`/api/cron/earnings-calendar-sync`) fetches, maps with `mapFinnhubEarnings`
 * and upserts into `market_earnings_calendar`; screens read that table.
 *
 * Nothing is invented: a row without a symbol or a valid date is skipped and
 * counted, and an estimate Finnhub does not give stays null.
 */

export type FinnhubEarningsRow = {
  date?: string | null;
  epsActual?: number | null;
  epsEstimate?: number | null;
  hour?: string | null;
  quarter?: number | null;
  revenueActual?: number | null;
  revenueEstimate?: number | null;
  symbol?: string | null;
  year?: number | null;
};

/** bmo = before market open, amc = after market close, dmh = during market hours. */
export type EarningsHour = "bmo" | "amc" | "dmh" | null;

export type EarningsCalendarRow = {
  symbol: string;
  report_date: string;
  hour: EarningsHour;
  quarter: number | null;
  fiscal_year: number | null;
  eps_estimate: number | null;
  eps_actual: number | null;
  revenue_estimate: number | null;
  revenue_actual: number | null;
  source: "finnhub";
};

export type EarningsMapResult = {
  rows: EarningsCalendarRow[];
  skipped: { noSymbol: number; noDate: number; duplicate: number };
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function hourOf(value: unknown): EarningsHour {
  const v = typeof value === "string" ? value.trim().toLowerCase() : "";
  return v === "bmo" || v === "amc" || v === "dmh" ? v : null;
}

export function mapFinnhubEarnings(input: readonly FinnhubEarningsRow[] | null | undefined): EarningsMapResult {
  const skipped = { noSymbol: 0, noDate: 0, duplicate: 0 };
  const seen = new Set<string>();
  const rows: EarningsCalendarRow[] = [];

  for (const raw of input ?? []) {
    const symbol = typeof raw?.symbol === "string" ? raw.symbol.trim().toUpperCase() : "";
    if (!symbol) {
      skipped.noSymbol += 1;
      continue;
    }
    const date = typeof raw?.date === "string" ? raw.date.trim().slice(0, 10) : "";
    if (!DATE_RE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
      skipped.noDate += 1;
      continue;
    }
    const key = `${symbol}|${date}`;
    if (seen.has(key)) {
      skipped.duplicate += 1;
      continue;
    }
    seen.add(key);
    rows.push({
      symbol,
      report_date: date,
      hour: hourOf(raw.hour),
      quarter: num(raw.quarter),
      fiscal_year: num(raw.year),
      eps_estimate: num(raw.epsEstimate),
      eps_actual: num(raw.epsActual),
      revenue_estimate: num(raw.revenueEstimate),
      revenue_actual: num(raw.revenueActual),
      source: "finnhub",
    });
  }

  return { rows, skipped };
}

/** The window the cron asks for: yesterday (late actuals) through `daysAhead` days out. */
export function earningsWindow(now: Date, daysAhead = 14): { from: string; to: string } {
  const day = 24 * 60 * 60 * 1000;
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(new Date(now.getTime() - day)), to: fmt(new Date(now.getTime() + daysAhead * day)) };
}

export function earningsHourLabel(hour: EarningsHour): string {
  if (hour === "bmo") return "Before open";
  if (hour === "amc") return "After close";
  if (hour === "dmh") return "During session";
  return "Time not given";
}

/**
 * Finnhub lists every US filer — thousands of rows a week. A phone screen
 * shows the biggest names: ranked by the revenue estimate Finnhub gives,
 * which is a stated number, not a guess. Rows without one go last.
 */
export function rankUpcomingEarnings<T extends { report_date: string; revenue_estimate: number | null }>(
  rows: readonly T[],
  todayIso: string,
  limit = 12,
): T[] {
  return rows
    .filter((r) => r.report_date >= todayIso)
    .slice()
    .sort((a, b) => {
      const ra = a.revenue_estimate ?? -1;
      const rb = b.revenue_estimate ?? -1;
      if (rb !== ra) return rb - ra;
      return a.report_date.localeCompare(b.report_date);
    })
    .slice(0, limit)
    .sort((a, b) => a.report_date.localeCompare(b.report_date));
}
