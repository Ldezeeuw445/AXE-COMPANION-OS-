// supabase/functions/ibkr-oauth/index.ts
// ─────────────────────────────────────────────────────────────────────
// Shared IBKR OAuth2 + PKCE callback for AXE Companion and Trading OS.
// ONE OAuth client, ONE redirect URI. Connecting from either app writes the
// same user_broker_accounts row (provider=ibkr, connection_method=cloud_ibkr)
// and the same token key, so the apps cannot disconnect each other.
//
// Phase 1: scope mcp.read only. Never requests mcp.write or mcp.orders.*.
// Tokens: public.axe_set_app_secret / axe_get_app_secrets / axe_delete_app_secret
// (service_role, app = ibkr_mcp). broker_connection_secrets stores only the key name.
//
// Trading OS start (same as Companion):
//   POST {SUPABASE_URL}/functions/v1/ibkr-oauth?action=start
//   Headers:
//     Authorization: Bearer {signed-in user's Supabase JWT}
//     apikey: {NEXT_PUBLIC_SUPABASE_ANON_KEY}
//     Content-Type: application/json
//   Body JSON:
//     { "return_to": "https://www.tradingosapp.com/<tos-path>?ibkr=connected" }
//   200: { "ok": true, "authorizeUrl": "https://api.ibkr.com/oauth2/authorize?..." }
//   Then redirect the browser to authorizeUrl. IBKR returns here; we redirect
//   to return_to (allowlisted host). Default hosts include tradingosapp.com.
//
// Trading OS / Companion disconnect (same shared function):
//   POST {SUPABASE_URL}/functions/v1/ibkr-oauth?action=disconnect
//   Headers:
//     Authorization: Bearer {signed-in user's Supabase JWT}
//     apikey: {NEXT_PUBLIC_SUPABASE_ANON_KEY}
//     Content-Type: application/json
//   Body JSON:
//     { "account_id": "<uuid>" }   // optional. Never send/trust user_id.
//   200: { "ok": true, "accountId": "<uuid>", "revokedAtIbkr": true|false,
//          "consentsHint": "To fully revoke access, open IBKR Client Portal…" }
//   Errors:
//     401 no/invalid JWT
//     404 feature flag off (ENABLE_IBKR_MCP / NEXT_PUBLIC_ENABLE_IBKR_MCP) or no IBKR account
//     409 multiple cloud_ibkr rows and no account_id
//     422 the owned row is not connection_method=cloud_ibkr
//     405 method is not POST
//   user_id is taken from the verified JWT only. A failed IBKR revoke does not
//   block local cleanup (secret store + broker_connection_secrets + status).
//
// Auth: start and disconnect use the signed-in user's JWT from either app.
// The IBKR callback has no JWT (verify_jwt stays false). PKCE verifier is an
// axe_ops secret keyed by state nonce.
//
// Source is in this PR; do not deploy until Luka approves.
// Deploy later: supabase functions deploy ibkr-oauth --no-verify-jwt
// Secrets: SUPABASE_SERVICE_ROLE_KEY (automatic), IBKR_OAUTH_STATE_SECRET,
//          optional IBKR_OAUTH_REDIRECT_URI / IBKR_OAUTH_CLIENT_ID,
//          optional IBKR_OAUTH_ALLOWED_RETURN_HOSTS,
//          ENABLE_IBKR_MCP or NEXT_PUBLIC_ENABLE_IBKR_MCP (disconnect 404s if unset)
// ─────────────────────────────────────────────────────────────────────

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import {
  IBKR_CONNECTION_METHOD,
  IBKR_HUB_BROKER_ID,
  IBKR_MCP_RESOURCE,
  IBKR_OAUTH_AUTHORIZE,
  IBKR_OAUTH_CLIENT_VAULT_NAME,
  IBKR_OAUTH_REGISTER,
  IBKR_OAUTH_REVOKE,
  IBKR_OAUTH_TOKEN,
  IBKR_DEFAULT_RETURN_HOSTS,
  IBKR_PKCE_VAULT_PREFIX,
  IBKR_PROVIDER,
  IBKR_READ_SCOPE,
  IBKR_SECRET_APP,
  IBKR_SNAPSHOT_SOURCE,
  IBKR_TOKEN_VAULT_PREFIX,
  IBKR_TRADING_MODE,
  IBKR_VAULT_PROVIDER,
} from "../_shared/ibkrConstants.ts";
import {
  disconnectHttpGuard,
  ibkrMcpFlagEnabled,
  ibkrTokenVaultName,
  runIbkrDisconnect,
  type CloudIbkrAccountRow,
} from "../_shared/ibkrDisconnect.ts";

function corsFor(req?: Request): Record<string, string> {
  const extra = env("IBKR_OAUTH_ALLOWED_RETURN_HOSTS")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const allowed = new Set([...IBKR_DEFAULT_RETURN_HOSTS, ...extra]);
  let allowOrigin = "*";
  const origin = req?.headers.get("origin") ?? "";
  try {
    if (origin) {
      const host = new URL(origin).hostname.toLowerCase();
      if (allowed.has(host)) allowOrigin = origin;
    }
  } catch {
    /* keep * */
  }
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    Vary: "Origin",
  };
}

function json(data: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsFor(req), "Content-Type": "application/json" },
  });
}

function env(name: string): string {
  return (Deno.env.get(name) ?? "").trim();
}

function redirectUri(): string {
  const explicit = env("IBKR_OAUTH_REDIRECT_URI");
  if (explicit) return explicit.replace(/\/+$/, "");
  const supabaseUrl = env("SUPABASE_URL");
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/ibkr-oauth`;
}

function bytesToB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256B64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToB64Url(new Uint8Array(digest));
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return bytesToB64Url(new Uint8Array(sig));
}

function timingSafeEqual(a: string, b: string): boolean {
  const max = Math.max(a.length, b.length);
  let mismatch = a.length === b.length ? 0 : 1;
  for (let i = 0; i < max; i += 1) mismatch |= (a.charCodeAt(i) ?? 0) ^ (b.charCodeAt(i) ?? 0);
  return mismatch === 0;
}

function stateSecret(): string {
  return env("IBKR_OAUTH_STATE_SECRET") || env("EDGE_SECRET") || env("SUPABASE_SERVICE_ROLE_KEY");
}

type SignedState = { v: 1; uid: string; n: string; iat: number; r: string };

async function signState(payload: SignedState): Promise<string> {
  const body = bytesToB64Url(new TextEncoder().encode(JSON.stringify(payload)));
  return `${body}.${await hmac(stateSecret(), body)}`;
}

async function verifyState(state: string): Promise<SignedState> {
  const dot = state.lastIndexOf(".");
  if (dot <= 0) throw new Error("OAuth state is malformed.");
  const body = state.slice(0, dot);
  const sig = state.slice(dot + 1);
  const expected = await hmac(stateSecret(), body);
  if (!timingSafeEqual(sig, expected)) throw new Error("OAuth state signature is invalid.");
  const parsed = JSON.parse(new TextDecoder().decode(b64UrlToBytes(body))) as SignedState;
  if (parsed.v !== 1 || !parsed.uid || !parsed.n) throw new Error("OAuth state payload is invalid.");
  if (Date.now() - parsed.iat > 15 * 60 * 1000) throw new Error("OAuth state has expired.");
  return parsed;
}

async function vaultRead(name: string): Promise<{ id: string; decrypted: string } | null> {
  const admin = adminClient();
  const { data, error } = await admin.rpc("axe_get_app_secrets", { p_app: IBKR_SECRET_APP });
  if (error) throw new Error(`axe_get_app_secrets failed: ${error.message}`);
  const rows = (data ?? []) as Array<{ key?: string; value?: string }>;
  const row = rows.find((r) => r.key === name);
  const value = typeof row?.value === "string" ? row.value : "";
  if (!value) return null;
  return { id: name, decrypted: value };
}

async function vaultUpsert(name: string, secret: string, description: string): Promise<void> {
  const admin = adminClient();
  const { error } = await admin.rpc("axe_set_app_secret", {
    p_app: IBKR_SECRET_APP,
    p_key: name,
    p_value: secret,
    p_description: description,
  });
  if (error) throw new Error(`axe_set_app_secret failed: ${error.message}`);
}

async function vaultDelete(name: string): Promise<void> {
  const admin = adminClient();
  const { error } = await admin.rpc("axe_delete_app_secret", {
    p_app: IBKR_SECRET_APP,
    p_key: name,
  });
  if (error) throw new Error(`axe_delete_app_secret failed: ${error.message}`);
}

function adminClient() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function userClient(jwt: string) {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function extractBearer(req: Request): string {
  const raw = req.headers.get("authorization") ?? "";
  const m = raw.match(/^Bearer\s+(.+)$/i);
  return (m?.[1] ?? "").trim();
}

function requestedScopeOk(scope: string | null | undefined): boolean {
  const parts = (scope ?? IBKR_READ_SCOPE).split(/[\s,]+/).filter(Boolean);
  if (parts.some((s) => s === "mcp.write" || s.startsWith("mcp.orders."))) return false;
  return parts.includes(IBKR_READ_SCOPE);
}

type DcrClient = {
  client_id: string;
  client_secret?: string;
  redirect_uri: string;
  token_endpoint_auth_method: string;
};

async function ensureClient(redirect: string): Promise<DcrClient> {
  const fromEnv = env("IBKR_OAUTH_CLIENT_ID");
  if (fromEnv) {
    return {
      client_id: fromEnv,
      client_secret: env("IBKR_OAUTH_CLIENT_SECRET") || undefined,
      redirect_uri: redirect,
      token_endpoint_auth_method: env("IBKR_OAUTH_CLIENT_SECRET") ? "client_secret_post" : "none",
    };
  }
  const stored = await vaultRead(IBKR_OAUTH_CLIENT_VAULT_NAME).catch(() => null);
  if (stored) return JSON.parse(stored.decrypted) as DcrClient;

  const res = await fetch(IBKR_OAUTH_REGISTER, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "AXE Companion / Trading OS",
      redirect_uris: [redirect],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: IBKR_READ_SCOPE,
      application_type: "web",
    }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof body.client_id !== "string") {
    throw new Error(
      "IBKR dynamic client registration failed. Luka may need to register the redirect URI with IBKR.",
    );
  }
  const client: DcrClient = {
    client_id: body.client_id,
    client_secret: typeof body.client_secret === "string" ? body.client_secret : undefined,
    redirect_uri: redirect,
    token_endpoint_auth_method: typeof body.token_endpoint_auth_method === "string"
      ? body.token_endpoint_auth_method
      : "none",
  };
  await vaultUpsert(IBKR_OAUTH_CLIENT_VAULT_NAME, JSON.stringify(client), "Shared IBKR OAuth client (DCR)");
  return client;
}

function allowedReturnHosts(): string[] {
  const extra = env("IBKR_OAUTH_ALLOWED_RETURN_HOSTS")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [...IBKR_DEFAULT_RETURN_HOSTS, ...extra];
}

function sanitizeReturnTo(raw: string | null | undefined): string {
  const fallback = "https://www.axecompanion.com/accounts?ibkr=connected";
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const allowed = allowedReturnHosts();
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    if (host === "localhost" || host === "127.0.0.1" || allowed.includes(host) || allowed.includes(url.host.toLowerCase())) {
      return url.toString();
    }
  } catch {
    /* fallback */
  }
  return fallback;
}

function mergeMeta(existing: Record<string, unknown> | null | undefined, now: string): Record<string, unknown> {
  const prev = existing && typeof existing === "object" && !Array.isArray(existing) ? { ...existing } : {};
  const prevIbkr =
    prev.ibkr && typeof prev.ibkr === "object" && !Array.isArray(prev.ibkr)
      ? { ...(prev.ibkr as Record<string, unknown>) }
      : {};
  const connectedAt = typeof prevIbkr.connectedAt === "string" ? prevIbkr.connectedAt : now;
  return {
    ...prev,
    ibkr: {
      ...prevIbkr,
      connection: "mcp",
      scopes: [IBKR_READ_SCOPE],
      readOnly: true,
      snapshotSource: IBKR_SNAPSHOT_SOURCE,
      connectedAt,
      lastSnapshotAt: prevIbkr.lastSnapshotAt ?? null,
      lastSnapshotError: null,
    },
  };
}

async function upsertAccount(userId: string): Promise<string> {
  const admin = adminClient();
  const now = new Date().toISOString();
  const { data: existing } = await admin
    .from("user_broker_accounts")
    .select("id,metadata")
    .eq("user_id", userId)
    .eq("connection_method", IBKR_CONNECTION_METHOD)
    .maybeSingle();

  const metadata = mergeMeta(
    existing?.metadata && typeof existing.metadata === "object" ? (existing.metadata as Record<string, unknown>) : {},
    now,
  );

  if (existing?.id) {
    await admin
      .from("user_broker_accounts")
      .update({
        provider: IBKR_PROVIDER,
        connection_method: IBKR_CONNECTION_METHOD,
        trading_mode: IBKR_TRADING_MODE,
        hub_broker_id: IBKR_HUB_BROKER_ID,
        provider_status: "connected",
        hub_status: "connected",
        status: "active",
        mt5_server: "IBKR MCP",
        masked_login: "IBKR · read-only",
        metadata,
        last_sync_at: now,
      })
      .eq("id", existing.id)
      .eq("user_id", userId);
    return existing.id as string;
  }

  const { data, error } = await admin
    .from("user_broker_accounts")
    .insert({
      user_id: userId,
      provider: IBKR_PROVIDER,
      label: "Interactive Brokers",
      status: "active",
      connection_method: IBKR_CONNECTION_METHOD,
      provider_status: "connected",
      hub_broker_id: IBKR_HUB_BROKER_ID,
      trading_mode: IBKR_TRADING_MODE,
      hub_status: "connected",
      mt5_login: null,
      mt5_server: "IBKR MCP",
      masked_login: "IBKR · read-only",
      last_sync_at: now,
      metadata,
    })
    .select("id")
    .single();
  if (error || !data?.id) throw new Error(error?.message ?? "Could not create IBKR account row.");
  return data.id as string;
}

async function handleStart(req: Request): Promise<Response> {
  const jwt = extractBearer(req);
  if (!jwt) return json({ ok: false, message: "Sign in to connect IBKR." }, 401, req);
  const userSb = userClient(jwt);
  const {
    data: { user },
    error,
  } = await userSb.auth.getUser(jwt);
  if (error || !user) return json({ ok: false, message: "Not signed in." }, 401, req);

  const body = req.method === "POST" ? ((await req.json().catch(() => ({}))) as { return_to?: string }) : {};
  const url = new URL(req.url);
  const returnTo = sanitizeReturnTo(body.return_to || url.searchParams.get("return_to"));
  const redirect = redirectUri();
  const client = await ensureClient(redirect);

  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const verifier = bytesToB64Url(verifierBytes);
  const challenge = await sha256B64Url(verifier);
  const nonceBytes = new Uint8Array(24);
  crypto.getRandomValues(nonceBytes);
  const nonce = bytesToB64Url(nonceBytes);
  const state = await signState({ v: 1, uid: user.id, n: nonce, iat: Date.now(), r: returnTo });

  await vaultUpsert(
    `${IBKR_PKCE_VAULT_PREFIX}${nonce}`,
    JSON.stringify({ userId: user.id, codeVerifier: verifier, returnTo, nonce, createdAt: new Date().toISOString() }),
    "Temporary IBKR PKCE verifier",
  );

  const authorize = new URL(IBKR_OAUTH_AUTHORIZE);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("client_id", client.client_id);
  authorize.searchParams.set("redirect_uri", redirect);
  authorize.searchParams.set("scope", IBKR_READ_SCOPE);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", challenge);
  authorize.searchParams.set("code_challenge_method", "S256");
  authorize.searchParams.set("resource", IBKR_MCP_RESOURCE);

  return json({ ok: true, authorizeUrl: authorize.toString() }, 200, req);
}

async function handleCallback(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const err = url.searchParams.get("error");
  if (err) {
    return json({ ok: false, message: `IBKR authorization was denied (${err}).` }, 400);
  }
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!code || !state) return json({ ok: false, message: "Missing OAuth code or state." }, 400);

  const parsed = await verifyState(state);
  const pkceRow = await vaultRead(`${IBKR_PKCE_VAULT_PREFIX}${parsed.n}`);
  if (!pkceRow) throw new Error("PKCE session was not found or already used.");
  const session = JSON.parse(pkceRow.decrypted) as { userId: string; codeVerifier: string; returnTo: string };
  if (session.userId !== parsed.uid) throw new Error("OAuth state user mismatch.");
  await vaultDelete(`${IBKR_PKCE_VAULT_PREFIX}${parsed.n}`);

  const redirect = redirectUri();
  const client = await ensureClient(redirect);
  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirect,
    client_id: client.client_id,
    code_verifier: session.codeVerifier,
    resource: IBKR_MCP_RESOURCE,
  });
  const tokenRes = await fetch(IBKR_OAUTH_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenBody.toString(),
  });
  const tokens = (await tokenRes.json().catch(() => ({}))) as Record<string, unknown>;
  if (!tokenRes.ok || typeof tokens.access_token !== "string") {
    throw new Error("IBKR token exchange failed.");
  }
  if (!requestedScopeOk(typeof tokens.scope === "string" ? tokens.scope : IBKR_READ_SCOPE)) {
    throw new Error("IBKR granted a write or order scope. Phase 1 refuses that token.");
  }

  const accountId = await upsertAccount(parsed.uid);
  const obtained_at = new Date().toISOString();
  const expires_in = typeof tokens.expires_in === "number" ? tokens.expires_in : 600;
  await vaultUpsert(
    `${IBKR_TOKEN_VAULT_PREFIX}${parsed.uid}_${accountId}`,
    JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: typeof tokens.refresh_token === "string" ? tokens.refresh_token : undefined,
      token_type: typeof tokens.token_type === "string" ? tokens.token_type : "Bearer",
      scope: typeof tokens.scope === "string" ? tokens.scope : IBKR_READ_SCOPE,
      expires_in,
      expires_at: new Date(Date.now() + expires_in * 1000).toISOString(),
      obtained_at,
    }),
    "IBKR MCP OAuth tokens — server-only",
  );

  const admin = adminClient();
  await admin.from("broker_connection_secrets").upsert(
    {
      account_id: accountId,
      user_id: parsed.uid,
      vault_provider: IBKR_VAULT_PROVIDER,
      vault_key: `${IBKR_TOKEN_VAULT_PREFIX}${parsed.uid}_${accountId}`,
      has_credentials: true,
      credential_hints: {
        token_type: "Bearer",
        scopes: [IBKR_READ_SCOPE],
        has_refresh_token: Boolean(tokens.refresh_token),
        snapshot_source: IBKR_SNAPSHOT_SOURCE,
      },
      updated_at: obtained_at,
    },
    { onConflict: "account_id" },
  );

  const dest = new URL(sanitizeReturnTo(session.returnTo || parsed.r));
  dest.searchParams.set("ibkr", "connected");
  return Response.redirect(dest.toString(), 302);
}

function ibkrMcpEnabled(): boolean {
  return ibkrMcpFlagEnabled(
    env("ENABLE_IBKR_MCP") || env("NEXT_PUBLIC_ENABLE_IBKR_MCP") || env("IBKR_MCP_ENABLED"),
  );
}

async function revokeAtIbkr(token: string): Promise<boolean> {
  try {
    const res = await fetch(IBKR_OAUTH_REVOKE, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }).toString(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function handleDisconnect(req: Request): Promise<Response> {
  const guard = disconnectHttpGuard({
    method: req.method,
    enabled: ibkrMcpEnabled(),
    jwt: extractBearer(req),
  });
  if (!guard.ok) return json({ ok: false, message: guard.message }, guard.status, req);

  const jwt = extractBearer(req);
  const userSb = userClient(jwt);
  const {
    data: { user },
    error,
  } = await userSb.auth.getUser(jwt);
  if (error || !user) return json({ ok: false, message: "Not signed in." }, 401, req);

  const raw = req.method === "POST" ? ((await req.json().catch(() => ({}))) as Record<string, unknown>) : {};
  const accountId = typeof raw.account_id === "string" ? raw.account_id.trim() : "";
  // Ignore raw.user_id — user id comes only from the verified JWT.

  const admin = adminClient();
  const result = await runIbkrDisconnect(
    {
      listAccounts: async (uid, id) => {
        let q = admin
          .from("user_broker_accounts")
          .select("id,user_id,connection_method,metadata")
          .eq("user_id", uid);
        if (id) q = q.eq("id", id);
        else q = q.eq("connection_method", IBKR_CONNECTION_METHOD);
        const { data, error: qErr } = await q;
        if (qErr) throw new Error(qErr.message);
        return (data ?? []) as CloudIbkrAccountRow[];
      },
      loadTokens: async (uid, id) => {
        const stored = await vaultRead(ibkrTokenVaultName(uid, id)).catch(() => null);
        if (!stored) return null;
        try {
          return JSON.parse(stored.decrypted) as { access_token?: string; refresh_token?: string };
        } catch {
          return null;
        }
      },
      revokeToken: revokeAtIbkr,
      deleteStoredTokens: async (uid, id) => {
        await vaultDelete(ibkrTokenVaultName(uid, id)).catch(() => undefined);
      },
      deleteSecretRow: async (uid, id) => {
        await admin.from("broker_connection_secrets").delete().eq("account_id", id).eq("user_id", uid);
      },
      updateAccountDisconnected: async (uid, id, metadata) => {
        await admin
          .from("user_broker_accounts")
          .update({
            provider_status: "disconnected",
            hub_status: "disconnected",
            status: "inactive",
            metadata,
          })
          .eq("id", id)
          .eq("user_id", uid);
      },
    },
    { userId: user.id, accountId: accountId || null },
  );

  if (!result.ok) return json({ ok: false, message: result.message }, result.status, req);
  return json(
    {
      ok: true,
      accountId: result.accountId,
      revokedAtIbkr: result.revokedAtIbkr,
      consentsHint: result.consentsHint,
    },
    200,
    req,
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsFor(req) });
  try {
    const url = new URL(req.url);
    const action = url.searchParams.get("action") || (url.searchParams.has("code") ? "callback" : "start");
    if (action === "disconnect") return await handleDisconnect(req);
    if (action === "start") return await handleStart(req);
    if (action === "callback") return await handleCallback(req);
    return json({ ok: false, message: "Unknown action." }, 400, req);
  } catch (e) {
    const message = e instanceof Error ? e.message : "IBKR OAuth failed.";
    return json({ ok: false, message }, 500, req);
  }
});
