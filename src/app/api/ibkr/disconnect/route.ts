import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { IBKR_CONSENTS_HINT } from "@/lib/ibkr/constants";
import { isIbkrMcpEnabled } from "@/lib/ibkr/env";
import { disconnectIbkrAccount } from "@/lib/ibkr/server/account";
import { disconnectIbkrViaEdge, isIbkrEdgeFallback } from "@/lib/ibkr/server/connect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Companion wrapper around the shared Edge action:
 * POST {SUPABASE_URL}/functions/v1/ibkr-oauth?action=disconnect
 * Falls back to the local core if the function is not deployed yet.
 */
export async function POST(request: Request) {
  if (!isIbkrMcpEnabled()) {
    return NextResponse.json({ ok: false, message: "IBKR MCP is not enabled." }, { status: 404 });
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: "Not signed in." }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { accountId?: string; account_id?: string };
  const accountId =
    (typeof body.account_id === "string" && body.account_id.trim()) ||
    (typeof body.accountId === "string" && body.accountId.trim()) ||
    "";

  const viaEdge = await disconnectIbkrViaEdge(supabase, accountId || null);
  if (viaEdge.ok) {
    return NextResponse.json({
      ok: true,
      accountId: viaEdge.accountId,
      revokedAtIbkr: viaEdge.revokedAtIbkr,
      consentsHint: viaEdge.consentsHint || IBKR_CONSENTS_HINT,
    });
  }
  if (!isIbkrEdgeFallback(viaEdge)) {
    return NextResponse.json({ ok: false, message: viaEdge.message }, { status: viaEdge.status });
  }

  const result = await disconnectIbkrAccount(supabase, user.id, accountId || null);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: result.status });
  }
  return NextResponse.json({
    ok: true,
    accountId: result.accountId,
    revokedAtIbkr: result.revokedAtIbkr,
    consentsHint: result.consentsHint || IBKR_CONSENTS_HINT,
  });
}
