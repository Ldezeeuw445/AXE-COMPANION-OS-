import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { IBKR_CONSENTS_HINT } from "@/lib/ibkr/constants";
import { isIbkrMcpEnabled } from "@/lib/ibkr/env";
import { disconnectIbkrAccount } from "@/lib/ibkr/server/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  const body = (await request.json().catch(() => ({}))) as { accountId?: string };
  const accountId = typeof body.accountId === "string" ? body.accountId.trim() : "";
  if (!accountId) {
    return NextResponse.json({ ok: false, message: "accountId is required." }, { status: 400 });
  }
  const result = await disconnectIbkrAccount(supabase, user.id, accountId);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 422 });
  }
  return NextResponse.json({ ok: true, consentsHint: result.consentsHint || IBKR_CONSENTS_HINT });
}
