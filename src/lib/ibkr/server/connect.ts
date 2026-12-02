import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicAppBaseUrl } from "@/lib/env";
import { IBKR_EDGE_FUNCTION } from "../constants";
import { ibkrEdgeFunctionUrl, isIbkrMcpEnabled } from "../env";

export async function startIbkrOAuth(
  supabase: SupabaseClient,
  returnTo?: string,
): Promise<{ ok: true; authorizeUrl: string } | { ok: false; status: number; message: string }> {
  if (!isIbkrMcpEnabled()) {
    return { ok: false, status: 404, message: "IBKR MCP is not enabled on this deployment." };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) {
    return { ok: false, status: 401, message: "Sign in to connect IBKR." };
  }

  const edge = ibkrEdgeFunctionUrl();
  if (!edge) {
    return {
      ok: false,
      status: 503,
      message: "IBKR OAuth callback is not configured. Set NEXT_PUBLIC_SUPABASE_URL and deploy the ibkr-oauth Edge Function.",
    };
  }

  const fallbackReturn = `${getPublicAppBaseUrl()}/accounts?ibkr=connected`;
  const res = await fetch(`${edge}?action=start`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    },
    body: JSON.stringify({
      return_to: returnTo || fallbackReturn,
      function: IBKR_EDGE_FUNCTION,
    }),
  });

  const body = (await res.json().catch(() => ({}))) as { authorizeUrl?: string; error?: string; message?: string };
  if (!res.ok || !body.authorizeUrl) {
    return {
      ok: false,
      status: res.status || 502,
      message:
        body.message ||
        body.error ||
        "IBKR OAuth is not available yet. The ibkr-oauth Edge Function is in this PR and still needs to be deployed.",
    };
  }
  return { ok: true, authorizeUrl: body.authorizeUrl };
}

/**
 * Shared disconnect via ibkr-oauth?action=disconnect. Companion UI and
 * /api/ibkr/disconnect call this so TOS and Companion use one Edge action.
 * Falls back to the local core if the function is not deployed yet.
 */
export type IbkrEdgeDisconnectResult =
  | { ok: true; accountId: string; revokedAtIbkr: boolean; consentsHint: string }
  | { ok: false; status: number; message: string }
  | { ok: false; fallback: true };

export function isIbkrEdgeFallback(
  result: IbkrEdgeDisconnectResult,
): result is { ok: false; fallback: true } {
  return "fallback" in result && result.fallback === true;
}

export async function disconnectIbkrViaEdge(
  supabase: SupabaseClient,
  accountId?: string | null,
): Promise<IbkrEdgeDisconnectResult> {
  if (!isIbkrMcpEnabled()) {
    return { ok: false, status: 404, message: "IBKR MCP is not enabled on this deployment." };
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) {
    return { ok: false, status: 401, message: "Sign in to disconnect IBKR." };
  }
  const edge = ibkrEdgeFunctionUrl();
  if (!edge) return { ok: false, fallback: true };

  try {
    const res = await fetch(`${edge}?action=disconnect`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
      },
      body: JSON.stringify(accountId ? { account_id: accountId } : {}),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      accountId?: string;
      revokedAtIbkr?: boolean;
      consentsHint?: string;
      message?: string;
      error?: string;
    };
    const gatewayMiss =
      res.status === 404 &&
      /function/i.test(`${payload.message ?? ""} ${payload.error ?? ""} ${JSON.stringify(payload)}`);
    if (gatewayMiss || res.status >= 500) return { ok: false, fallback: true };
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        status: res.status || 502,
        message: payload.message || payload.error || "IBKR disconnect failed.",
      };
    }
    return {
      ok: true,
      accountId: payload.accountId ?? accountId ?? "",
      revokedAtIbkr: Boolean(payload.revokedAtIbkr),
      consentsHint: payload.consentsHint || "",
    };
  } catch {
    return { ok: false, fallback: true };
  }
}
