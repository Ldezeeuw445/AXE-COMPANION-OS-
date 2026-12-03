import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isIbkrMcpEnabled } from "@/lib/ibkr/env";
import { startIbkrOAuth } from "@/lib/ibkr/server/connect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Starts IBKR OAuth (mcp.read only) by asking the shared ibkr-oauth Edge
 * Function for an authorize URL, then redirecting the browser to IBKR.
 * No username/password is collected in Companion.
 */
export async function GET(request: Request) {
  if (!isIbkrMcpEnabled()) {
    return NextResponse.json({ ok: false, message: "IBKR MCP is not enabled." }, { status: 404 });
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }
  const url = new URL(request.url);
  const returnTo = url.searchParams.get("returnTo") ?? undefined;
  const result = await startIbkrOAuth(supabase, returnTo);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: result.status });
  }
  return NextResponse.redirect(result.authorizeUrl);
}

export async function POST(request: Request) {
  if (!isIbkrMcpEnabled()) {
    return NextResponse.json({ ok: false, message: "IBKR MCP is not enabled." }, { status: 404 });
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }
  const body = (await request.json().catch(() => ({}))) as { returnTo?: string };
  const result = await startIbkrOAuth(supabase, body.returnTo);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: result.status });
  }
  return NextResponse.json({ ok: true, authorizeUrl: result.authorizeUrl });
}
