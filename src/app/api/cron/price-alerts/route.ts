import type { NextRequest } from "next/server";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/serviceRole";
import { runPriceAlertSweep } from "@/lib/alerts/priceAlertSweep";
import { evaluatePriceAlertsForUserWithPush } from "@/services/priceAlertCronBridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * pg_cron, every minute (`axe-companion-price-alerts` → axe_ops.dispatch_cron)
 * — price alerts checked on the server for every user, so they fire with both
 * apps closed. See src/lib/alerts/priceAlertSweep.ts. Secured with CRON_SECRET
 * like the other sweeps. Never places an order.
 */
let running = false;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  // A slow minute must not start a second sweep next to the first.
  if (running) return Response.json({ ok: true, skipped: "already_running" });

  const supabase = createServiceRoleSupabaseClient();
  if (!supabase) {
    return Response.json({ error: "supabase_service_role_missing" }, { status: 503 });
  }

  running = true;
  try {
    const summary = await runPriceAlertSweep(supabase, evaluatePriceAlertsForUserWithPush);
    return Response.json(summary);
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  } finally {
    running = false;
  }
}
