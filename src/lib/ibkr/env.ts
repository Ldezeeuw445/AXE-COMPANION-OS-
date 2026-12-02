import { isIbkrBrokerEnabled } from "@/lib/broker/brokerAvailability";
import { IBKR_FEATURE_FLAG } from "./constants";

/** Phase 1 IBKR MCP. Default OFF so a later merge does not expose the surface. */
export function isIbkrMcpEnabled(): boolean {
  void IBKR_FEATURE_FLAG;
  return isIbkrBrokerEnabled();
}

export function ibkrOAuthRedirectUri(): string | null {
  const explicit = process.env.IBKR_OAUTH_REDIRECT_URI?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  if (!supabaseUrl) return null;
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/ibkr-oauth`;
}

export function ibkrEdgeFunctionUrl(): string | null {
  return ibkrOAuthRedirectUri();
}
