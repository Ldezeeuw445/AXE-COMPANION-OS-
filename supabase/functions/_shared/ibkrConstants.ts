/** Keep in sync with src/lib/ibkr/constants.ts — Edge Functions cannot import from src/. */

export const IBKR_MCP_RESOURCE = "https://api.ibkr.com/v1/api/mcp-public";
export const IBKR_OAUTH_AUTHORIZE = "https://api.ibkr.com/oauth2/authorize";
export const IBKR_OAUTH_TOKEN = "https://api.ibkr.com/oauth2/api/v1/token";
export const IBKR_OAUTH_REVOKE = "https://api.ibkr.com/oauth2/api/v1/token/revoke";
export const IBKR_OAUTH_REGISTER = "https://api.ibkr.com/oauth2/register";
export const IBKR_READ_SCOPE = "mcp.read";
export const IBKR_PROVIDER = "ibkr";
export const IBKR_CONNECTION_METHOD = "cloud_ibkr";
export const IBKR_HUB_BROKER_ID = "ibkr-style";
export const IBKR_TRADING_MODE = "readonly";
export const IBKR_SNAPSHOT_SOURCE = "ibkr_mcp";
export const IBKR_VAULT_PROVIDER = "supabase_vault";
export const IBKR_OAUTH_CLIENT_VAULT_NAME = "ibkr_oauth_dcr_client";
export const IBKR_PKCE_VAULT_PREFIX = "ibkr_oauth_pkce_";
export const IBKR_TOKEN_VAULT_PREFIX = "ibkr_mcp_tokens_";
export const IBKR_SECRET_APP = "ibkr_mcp";
export const IBKR_CONSENTS_HINT =
  "To fully revoke access, open IBKR Client Portal → Settings → Manage Third-Party Consents.";
export const IBKR_DEFAULT_RETURN_HOSTS = [
  "www.axecompanion.com",
  "axecompanion.com",
  "www.tradingosapp.com",
  "tradingosapp.com",
  "localhost",
  "127.0.0.1",
];
