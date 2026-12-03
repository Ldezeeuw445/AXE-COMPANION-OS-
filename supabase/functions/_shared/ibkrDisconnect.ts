/**
 * Shared IBKR MCP disconnect rules for the ibkr-oauth Edge Function and
 * Companion. Pure TypeScript — no Deno, no live IBKR calls.
 *
 * HTTP contract (Edge):
 *   POST {SUPABASE_URL}/functions/v1/ibkr-oauth?action=disconnect
 *   Authorization: Bearer {signed-in user's Supabase JWT}
 *   apikey: {NEXT_PUBLIC_SUPABASE_ANON_KEY}
 *   Content-Type: application/json
 *   Body: { "account_id"?: "<uuid>" }   // never trust user_id from the body
 *   200: { ok: true, accountId, revokedAtIbkr, consentsHint }
 *   401 invalid/missing JWT · 404 flag off or no IBKR account
 *   409 multiple cloud_ibkr rows and no account_id
 *   422 owned row is not connection_method=cloud_ibkr
 *   405 method is not POST
 */

import {
  IBKR_CONNECTION_METHOD,
  IBKR_CONSENTS_HINT,
  IBKR_TOKEN_VAULT_PREFIX,
} from "./ibkrConstants.ts";

export { IBKR_CONSENTS_HINT, IBKR_CONNECTION_METHOD, IBKR_TOKEN_VAULT_PREFIX };

export type CloudIbkrAccountRow = {
  id: string;
  user_id: string;
  connection_method: string | null;
  metadata: Record<string, unknown> | null;
};

export type DisconnectErrorStatus = 401 | 404 | 405 | 409 | 422;
export type DisconnectOk = {
  ok: true;
  status: 200;
  accountId: string;
  revokedAtIbkr: boolean;
  consentsHint: string;
};
export type DisconnectErr = { ok: false; status: DisconnectErrorStatus; message: string };
export type DisconnectResult = DisconnectOk | DisconnectErr;

export function ibkrMcpFlagEnabled(raw: string | null | undefined): boolean {
  const v = (raw ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on";
}

export function ibkrTokenVaultName(userId: string, accountId: string): string {
  return `${IBKR_TOKEN_VAULT_PREFIX}${userId}_${accountId}`;
}

export function disconnectHttpGuard(input: {
  method: string;
  enabled: boolean;
  jwt: string | null | undefined;
}): DisconnectErr | { ok: true } {
  if (input.method.toUpperCase() !== "POST") {
    return { ok: false, status: 405, message: "Method not allowed." };
  }
  if (!input.enabled) {
    return { ok: false, status: 404, message: "IBKR MCP is not enabled." };
  }
  if (!input.jwt) {
    return { ok: false, status: 401, message: "Sign in to disconnect IBKR." };
  }
  return { ok: true };
}

/**
 * Pick the cloud_ibkr row to disconnect. `rows` must already be scoped to
 * the JWT user — never pass another user's rows in.
 */
export function selectCloudIbkrAccount(input: {
  userId: string;
  accountId?: string | null;
  rows: CloudIbkrAccountRow[];
}): { ok: true; account: CloudIbkrAccountRow } | DisconnectErr {
  const owned = input.rows.filter((row) => row.user_id === input.userId);
  const wanted = (input.accountId ?? "").trim();
  if (wanted) {
    const row = owned.find((r) => r.id === wanted);
    if (!row) return { ok: false, status: 404, message: "IBKR account not found." };
    if (row.connection_method !== IBKR_CONNECTION_METHOD) {
      return { ok: false, status: 422, message: "That account is not an IBKR MCP connection." };
    }
    return { ok: true, account: row };
  }
  const ibkr = owned.filter((r) => r.connection_method === IBKR_CONNECTION_METHOD);
  if (ibkr.length === 0) return { ok: false, status: 404, message: "IBKR account not found." };
  if (ibkr.length > 1) {
    return { ok: false, status: 409, message: "Multiple IBKR accounts; pass account_id." };
  }
  return { ok: true, account: ibkr[0] };
}

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? { ...(value as Record<string, unknown>) }
    : {};
}

/** jsonb-merge of metadata.ibkr only. Does not delete trades or the account row. */
export function disconnectedIbkrMetadata(
  existing: Record<string, unknown> | null | undefined,
  nowIso: string,
): Record<string, unknown> {
  const prev = rec(existing);
  const prevIbkr = rec(prev.ibkr);
  return {
    ...prev,
    ibkr: {
      ...prevIbkr,
      connection: "disconnected",
      readOnly: true,
      lastSnapshotError: "disconnected",
      disconnectedAt: nowIso,
    },
  };
}

export type StoredIbkrTokens = {
  access_token?: string;
  refresh_token?: string;
};

export type IbkrDisconnectDeps = {
  listAccounts: (userId: string, accountId?: string | null) => Promise<CloudIbkrAccountRow[]>;
  loadTokens: (userId: string, accountId: string) => Promise<StoredIbkrTokens | null>;
  revokeToken: (token: string) => Promise<boolean>;
  deleteStoredTokens: (userId: string, accountId: string) => Promise<void>;
  deleteSecretRow: (userId: string, accountId: string) => Promise<void>;
  updateAccountDisconnected: (
    userId: string,
    accountId: string,
    metadata: Record<string, unknown>,
  ) => Promise<void>;
  now?: () => string;
};

export async function runIbkrDisconnect(
  deps: IbkrDisconnectDeps,
  input: { userId: string; accountId?: string | null },
): Promise<DisconnectResult> {
  const userId = input.userId;
  const rows = await deps.listAccounts(userId, input.accountId);
  const picked = selectCloudIbkrAccount({ userId, accountId: input.accountId, rows });
  if (!picked.ok) return picked;
  const account = picked.account;

  let revokedAtIbkr = false;
  try {
    const tokens = await deps.loadTokens(userId, account.id);
    const toRevoke = [tokens?.access_token, tokens?.refresh_token].filter(
      (t): t is string => typeof t === "string" && t.length > 0,
    );
    if (toRevoke.length > 0) {
      const results = await Promise.all(toRevoke.map((token) => deps.revokeToken(token)));
      revokedAtIbkr = results.every(Boolean);
    }
  } catch {
    revokedAtIbkr = false;
  }

  await deps.deleteStoredTokens(userId, account.id);
  await deps.deleteSecretRow(userId, account.id);

  const metadata = disconnectedIbkrMetadata(account.metadata, (deps.now ?? (() => new Date().toISOString()))());
  await deps.updateAccountDisconnected(userId, account.id, metadata);

  return {
    ok: true,
    status: 200,
    accountId: account.id,
    revokedAtIbkr,
    consentsHint: IBKR_CONSENTS_HINT,
  };
}
