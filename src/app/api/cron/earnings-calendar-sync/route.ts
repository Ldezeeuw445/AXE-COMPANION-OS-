import type { NextRequest } from "next/server";
import { hasCronSecret } from "@/lib/auth/cronSecret";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/serviceRole";
import { getFinnhubKey } from "@/lib/market/providerStatus";
import { getMarketProxyRequest } from "@/lib/market/marketProxyClient";
import {
  earningsWindow,
  mapFinnhubEarnings,
  type FinnhubEarningsRow,
} from "@/lib/market/earningsCalendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Fill `market_earnings_calendar` from Finnhub `/calendar/earnings`.
 *
 * The calendar on the Market page and on Trading OS only had economic
 * releases; earnings were promised on the landing page and missing in the
 * app. Finnhub serves them with the key the economic calendar already uses.
 *
 * Direct with FINNHUB_API_KEY on the host; without it, through the
 * market-proxy edge function, which holds the same key in Supabase secrets.
 * Every run writes its outcome to `intel_sync_log` (feed `earningsCalendar`),
 * so an empty table always says why.
 *
 * Secured with CRON_SECRET, scheduled by pg_cron (see docs/CRON-RUNBOOK.md).
 */

type FetchResult = { rows: FinnhubEarningsRow[]; via: "finnhub" | "market-proxy" } | { error: string };

async function fetchDirect(apiKey: string, from: string, to: string): Promise<FetchResult> {
  const params = new URLSearchParams({ from, to, token: apiKey });
  const res = await fetch(`https://finnhub.io/api/v1/calendar/earnings?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) return { error: `finnhub_http_${res.status}` };
  const body = (await res.json()) as { earningsCalendar?: FinnhubEarningsRow[] };
  return { rows: body.earningsCalendar ?? [], via: "finnhub" };
}

async function fetchViaProxy(from: string, to: string): Promise<FetchResult> {
  const proxy = getMarketProxyRequest();
  if (!proxy) return { error: "finnhub_key_missing_and_no_market_proxy" };
  const res = await fetch(proxy.url, {
    method: "POST",
    headers: proxy.headers,
    body: JSON.stringify({ action: "earningsCalendar", from, to }),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as
    | { ok?: boolean; error?: string; data?: { earningsCalendar?: FinnhubEarningsRow[] } }
    | null;
  if (!res.ok || !body?.ok) return { error: `market_proxy_${body?.error ?? res.status}` };
  return { rows: body.data?.earningsCalendar ?? [], via: "market-proxy" };
}

export async function GET(request: NextRequest) {
  if (!hasCronSecret(request.headers)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = createServiceRoleSupabaseClient();
  if (!supabase) {
    return Response.json({ error: "supabase_service_role_missing" }, { status: 503 });
  }

  const { from, to } = earningsWindow(new Date(), 14);
  const apiKey = getFinnhubKey();
  let fetched: FetchResult;
  try {
    fetched = apiKey ? await fetchDirect(apiKey, from, to) : await fetchViaProxy(from, to);
  } catch (error) {
    fetched = { error: error instanceof Error ? error.message.slice(0, 200) : "fetch_failed" };
  }

  const logSync = async (rowsSynced: number, lastError: string | null, source: string) => {
    await supabase.from("intel_sync_log").upsert(
      {
        feed_id: "earningsCalendar",
        last_sync_at: new Date().toISOString(),
        rows_synced: rowsSynced,
        last_error: lastError,
        source,
      },
      { onConflict: "feed_id" },
    );
  };

  if ("error" in fetched) {
    await logSync(0, fetched.error, apiKey ? "finnhub" : "market-proxy");
    return Response.json({ ok: false, from, to, error: fetched.error }, { status: 502 });
  }

  const { rows, skipped } = mapFinnhubEarnings(fetched.rows);
  if (rows.length === 0) {
    const reason = `empty_earnings_calendar (received ${fetched.rows.length})`;
    await logSync(0, reason, fetched.via);
    return Response.json({ ok: false, from, to, received: fetched.rows.length, skipped, error: reason }, { status: 502 });
  }

  const fetchedAt = new Date().toISOString();
  let upserted = 0;
  let upsertError: string | null = null;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map((r) => ({ ...r, fetched_at: fetchedAt }));
    const { error } = await supabase
      .from("market_earnings_calendar")
      .upsert(chunk, { onConflict: "symbol,report_date" });
    if (error) {
      upsertError = error.message.slice(0, 200);
      break;
    }
    upserted += chunk.length;
  }

  await logSync(upserted, upsertError, fetched.via);
  return Response.json(
    { ok: upsertError === null, from, to, via: fetched.via, received: fetched.rows.length, upserted, skipped, error: upsertError },
    { status: upsertError ? 500 : 200 },
  );
}
