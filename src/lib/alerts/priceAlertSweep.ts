/**
 * Every minute: check every user's price alerts on the server, so an alert
 * fires with every app closed (build list C4).
 *
 * Until now the only server path was the AXE watcher, every 15 minutes and for
 * at most 30 users, next to briefings, smart rules and feed work. A price alert
 * that fires 14 minutes after the cross is no use to a trader, and a user past
 * the 30 watcher slots got no server check at all.
 *
 * This sweep does only the light part: read the active price alerts (symbol,
 * above/below, level), read the live prices both apps already keep in
 * `chart_live_snapshots`, and fire a cross through the same evaluator the
 * watcher uses (`evaluatePriceAlertsForUser`). A firing is claimed once per
 * alert (`claimAlertTrigger`, with the alert's cooldown), so the watcher and
 * this sweep can never both fire the same cross. Never places an order: the
 * evaluator only claims, writes the feed and pushes.
 *
 * Honest limits: an alert on a symbol without a live price row is not checked
 * (there is no price to compare); the first check of a new alert only records
 * the price, because a cross needs a price before and after.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { isEvaluablePriceAlert, type PriceAlertRow } from "@/lib/alerts/tosPriceAlert";

export const PRICE_ALERT_SWEEP_MAX_USERS = 200;

export type EvaluateForUser = (
  supabase: SupabaseClient,
  userId: string,
  opts: { accountId: string | null; hasPush: boolean },
) => Promise<{ triggered: number; pushed: number; baselined: number }>;

export type PriceAlertSweepSummary = {
  ok: true;
  alerts: number;
  users: number;
  triggered: number;
  pushed: number;
  baselined: number;
  failedUsers: number;
};

/** Users with at least one alert the evaluator can check, most alerts first, capped. */
export function sweepUsers(rows: PriceAlertRow[], max = PRICE_ALERT_SWEEP_MAX_USERS): string[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!isEvaluablePriceAlert(row)) continue;
    const uid = String(row.user_id ?? "");
    if (!uid) continue;
    counts.set(uid, (counts.get(uid) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([uid]) => uid);
}

export async function runPriceAlertSweep(
  supabase: SupabaseClient,
  evaluate: EvaluateForUser,
  opts: { maxUsers?: number } = {},
): Promise<PriceAlertSweepSummary> {
  const summary: PriceAlertSweepSummary = {
    ok: true,
    alerts: 0,
    users: 0,
    triggered: 0,
    pushed: 0,
    baselined: 0,
    failedUsers: 0,
  };

  const { data, error } = await supabase
    .from("user_alerts")
    .select("id,user_id,symbol,type,condition,threshold,status,triggered_at,account_id,metadata")
    .eq("status", "active")
    .eq("type", "price")
    .limit(2000);
  if (error) throw new Error(`user_alerts: ${error.message}`);

  const rows = (data ?? []) as PriceAlertRow[];
  summary.alerts = rows.filter(isEvaluablePriceAlert).length;
  const users = sweepUsers(rows, opts.maxUsers);
  summary.users = users.length;
  if (users.length === 0) return summary;

  const { data: pushRows } = await supabase
    .from("push_subscriptions")
    .select("user_id")
    .in("user_id", users);
  const withPush = new Set((pushRows ?? []).map((r: { user_id: string | null }) => String(r.user_id ?? "")));

  for (const userId of users) {
    try {
      // accountId null: the user's live prices from every account. An alert is
      // about a symbol, and the same price row serves whichever account it is on.
      const res = await evaluate(supabase, userId, { accountId: null, hasPush: withPush.has(userId) });
      summary.triggered += res.triggered;
      summary.pushed += res.pushed;
      summary.baselined += res.baselined;
    } catch {
      summary.failedUsers += 1;
    }
  }
  return summary;
}
