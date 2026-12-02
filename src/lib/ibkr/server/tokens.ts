import "server-only";

import { IBKR_MCP_RESOURCE, IBKR_OAUTH_REVOKE, IBKR_OAUTH_TOKEN, IBKR_READ_SCOPE } from "../constants";
import { assertReadOnlyScopes } from "../scopes";
import type { IbkrOAuthTokens, IbkrRegisteredClient } from "../types";
import { parseJsonSecret, vaultConfigFromEnv, vaultDeleteSecret, vaultReadSecret, vaultUpsertSecret } from "./vault";

function tokenVaultName(userId: string, accountId: string): string {
  return `ibkr_mcp_tokens_${userId}_${accountId}`;
}

function formBody(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

function expiryIso(tokens: { expires_in?: number; obtained_at: string }): string {
  const seconds = Number(tokens.expires_in);
  const start = Date.parse(tokens.obtained_at);
  if (!Number.isFinite(seconds) || !Number.isFinite(start)) {
    return new Date(Date.now() + 10 * 60 * 1000).toISOString();
  }
  return new Date(start + seconds * 1000).toISOString();
}

function authHeaders(client: IbkrRegisteredClient | null): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  if (client?.client_secret && client.token_endpoint_auth_method !== "none") {
    headers.Authorization = `Basic ${Buffer.from(`${client.client_id}:${client.client_secret}`).toString("base64")}`;
  }
  return headers;
}

export async function exchangeIbkrRefreshToken(
  refreshToken: string,
  client: IbkrRegisteredClient | null,
): Promise<IbkrOAuthTokens> {
  const params: Record<string, string> = {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    resource: IBKR_MCP_RESOURCE,
  };
  if (client?.client_id) params.client_id = client.client_id;
  const res = await fetch(IBKR_OAUTH_TOKEN, {
    method: "POST",
    headers: authHeaders(client),
    body: formBody(params),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof body.access_token !== "string") {
    throw new Error("IBKR token refresh failed.");
  }
  const scope = typeof body.scope === "string" ? body.scope : IBKR_READ_SCOPE;
  const scopeCheck = assertReadOnlyScopes(scope);
  if (!scopeCheck.ok) throw new Error(scopeCheck.reason);
  const obtained_at = new Date().toISOString();
  const tokens: IbkrOAuthTokens = {
    access_token: body.access_token,
    refresh_token: typeof body.refresh_token === "string" ? body.refresh_token : refreshToken,
    token_type: typeof body.token_type === "string" ? body.token_type : "Bearer",
    scope,
    expires_in: typeof body.expires_in === "number" ? body.expires_in : undefined,
    obtained_at,
  };
  tokens.expires_at = expiryIso(tokens);
  return tokens;
}

export async function revokeIbkrToken(token: string, client: IbkrRegisteredClient | null): Promise<boolean> {
  const params: Record<string, string> = { token };
  if (client?.client_id) params.client_id = client.client_id;
  try {
    const res = await fetch(IBKR_OAUTH_REVOKE, {
      method: "POST",
      headers: authHeaders(client),
      body: formBody(params),
    });
    return res.ok;
  } catch {
    /* best-effort; Client Portal consents are the source of truth */
    return false;
  }
}

export async function loadIbkrTokens(userId: string, accountId: string): Promise<IbkrOAuthTokens | null> {
  const cfg = vaultConfigFromEnv();
  if (!cfg) return null;
  const row = await vaultReadSecret(cfg, tokenVaultName(userId, accountId));
  if (!row) return null;
  return parseJsonSecret<IbkrOAuthTokens>(row.decrypted);
}

export async function storeIbkrTokens(
  userId: string,
  accountId: string,
  tokens: IbkrOAuthTokens,
): Promise<string> {
  const cfg = vaultConfigFromEnv();
  if (!cfg) throw new Error("IBKR token store is not configured (need SUPABASE_SERVICE_ROLE_KEY).");
  return vaultUpsertSecret(
    cfg,
    tokenVaultName(userId, accountId),
    JSON.stringify(tokens),
    "IBKR MCP OAuth tokens — server-only, never expose to the browser.",
  );
}

export async function deleteIbkrTokens(userId: string, accountId: string): Promise<void> {
  const cfg = vaultConfigFromEnv();
  if (!cfg) return;
  await vaultDeleteSecret(cfg, tokenVaultName(userId, accountId));
}

export async function accessTokenForAccount(
  userId: string,
  accountId: string,
  client: IbkrRegisteredClient | null = null,
): Promise<string> {
  const tokens = await loadIbkrTokens(userId, accountId);
  if (!tokens?.access_token) throw new Error("IBKR is not connected.");
  const expiresAt = tokens.expires_at ? Date.parse(tokens.expires_at) : 0;
  const stale = !Number.isFinite(expiresAt) || expiresAt < Date.now() + 60_000;
  if (!stale) return tokens.access_token;
  if (!tokens.refresh_token) throw new Error("IBKR session expired. Reconnect IBKR.");
  const refreshed = await exchangeIbkrRefreshToken(tokens.refresh_token, client);
  await storeIbkrTokens(userId, accountId, refreshed);
  return refreshed.access_token;
}
