/**
 * IBKR official remote MCP (AI Integration) — Phase 1 read-only constants.
 *
 * This is not IBKR Gateway/TWS and not the older Web API OAuth 1.0a path.
 * Keep in sync with supabase/functions/_shared/ibkrConstants.ts.
 */

export const IBKR_MCP_RESOURCE = "https://api.ibkr.com/v1/api/mcp-public";
export const IBKR_OAUTH_AUTHORIZE = "https://api.ibkr.com/oauth2/authorize";
export const IBKR_OAUTH_TOKEN = "https://api.ibkr.com/oauth2/api/v1/token";
export const IBKR_OAUTH_REVOKE = "https://api.ibkr.com/oauth2/api/v1/token/revoke";
export const IBKR_OAUTH_REGISTER = "https://api.ibkr.com/oauth2/register";
export const IBKR_OAUTH_ISSUER = "https://api.ibkr.com";

/** Phase 1 requests this scope and nothing else. */
export const IBKR_READ_SCOPE = "mcp.read";

export const IBKR_WRITE_SCOPES = [
  "mcp.write",
  "mcp.orders.stage",
  "mcp.orders.submit",
] as const;

export const IBKR_PROVIDER = "ibkr";
export const IBKR_CONNECTION_METHOD = "cloud_ibkr";
export const IBKR_HUB_BROKER_ID = "ibkr-style";
export const IBKR_TRADING_MODE = "readonly";
export const IBKR_SNAPSHOT_SOURCE = "ibkr_mcp";
export const IBKR_VAULT_PROVIDER = "supabase_vault";

export const IBKR_READ_ONLY_LABEL = "IBKR · alleen lezen";

export const IBKR_CLIENT_PORTAL_CONSENTS =
  "https://ndcdyn.interactivebrokers.com/sso/Login?forwardTo=22";

export const IBKR_CONSENTS_HINT =
  "To fully revoke access, open IBKR Client Portal → Settings → Manage Third-Party Consents.";

/** Latest closed trades written per snapshot. Older rows in broker_trades are left alone. */
export const IBKR_TRADE_SNAPSHOT_LIMIT = 50;

export const IBKR_FEATURE_FLAG = "NEXT_PUBLIC_ENABLE_IBKR_MCP";

export const IBKR_OAUTH_CLIENT_VAULT_NAME = "ibkr_oauth_dcr_client";
export const IBKR_PKCE_VAULT_PREFIX = "ibkr_oauth_pkce_";
export const IBKR_TOKEN_VAULT_PREFIX = "ibkr_mcp_tokens_";

export const IBKR_EDGE_FUNCTION = "ibkr-oauth";

/**
 * Default return_to hosts for the shared ibkr-oauth callback.
 * Trading OS is confirmed in this repo as tradingosapp.com (handoff + ecosystem).
 * Extra hosts: IBKR_OAUTH_ALLOWED_RETURN_HOSTS (comma-separated).
 */
export const IBKR_DEFAULT_RETURN_HOSTS = [
  "www.axecompanion.com",
  "axecompanion.com",
  "www.tradingosapp.com",
  "tradingosapp.com",
  "localhost",
  "127.0.0.1",
] as const;

export function parseExtraReturnHosts(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function ibkrAllowedReturnHosts(extraRaw?: string | null): string[] {
  return [...IBKR_DEFAULT_RETURN_HOSTS, ...parseExtraReturnHosts(extraRaw)];
}
