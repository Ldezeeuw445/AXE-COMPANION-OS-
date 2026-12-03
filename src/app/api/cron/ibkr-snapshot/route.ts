import type { NextRequest } from "next/server";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/serviceRole";
import { isIbkrMcpEnabled } from "@/lib/ibkr/env";
import { refreshAllIbkrSnapshots } from "@/lib/ibkr/server/poller";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Host cron — refresh IBKR MCP read snapshots.
 * Disabled unless NEXT_PUBLIC_ENABLE_IBKR_MCP is on. Never places orders.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isIbkrMcpEnabled()) {
    return Response.json({ ok: true, skipped: true, reason: "ibkr_mcp_disabled" });
  }
  const supabase = createServiceRoleSupabaseClient();
  if (!supabase) {
    return Response.json({ error: "supabase_service_role_missing" }, { status: 503 });
  }
  const summary = await refreshAllIbkrSnapshots(supabase);
  return Response.json({ ok: true, scanned: summary.scanned, succeeded: summary.succeeded, failed: summary.failed });
}
