import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { sessionIsUser, syncWriteClient } from "@/lib/supabase/syncWriteClient";
import {
  IBKR_CONNECTION_METHOD,
  IBKR_CONSENTS_HINT,
  IBKR_HUB_BROKER_ID,
  IBKR_PROVIDER,
  IBKR_READ_SCOPE,
  IBKR_SNAPSHOT_SOURCE,
  IBKR_TOKEN_VAULT_PREFIX,
  IBKR_TRADING_MODE,
  IBKR_VAULT_PROVIDER,
} from "../constants";
import { emptyIbkrConnectionMeta, mergeIbkrMetadata } from "../metadata";
import { deleteIbkrTokens, loadIbkrTokens, revokeIbkrToken } from "./tokens";

export const IBKR_CREDENTIAL_HINTS = {
  token_type: "Bearer",
  scopes: [IBKR_READ_SCOPE],
  has_refresh_token: true,
  snapshot_source: IBKR_SNAPSHOT_SOURCE,
} as const;

export async function findIbkrAccount(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ id: string; metadata: Record<string, unknown> | null; provider_status: string | null } | null> {
  const { data, error } = await supabase
    .from("user_broker_accounts")
    .select("id,metadata,provider_status")
    .eq("user_id", userId)
    .eq("connection_method", IBKR_CONNECTION_METHOD)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function upsertIbkrSecretPointer(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
  vaultKey: string,
): Promise<void> {
  const db = syncWriteClient(supabase);
  const { error } = await db.from("broker_connection_secrets").upsert(
    {
      account_id: accountId,
      user_id: userId,
      vault_provider: IBKR_VAULT_PROVIDER,
      vault_key: vaultKey,
      has_credentials: true,
      credential_hints: IBKR_CREDENTIAL_HINTS,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "account_id" },
  );
  if (error) throw new Error(error.message);
}

export async function ensureIbkrAccountRow(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ ok: true; accountId: string; created: boolean } | { ok: false; message: string }> {
  const existing = await findIbkrAccount(supabase, userId);
  const now = new Date().toISOString();
  if (existing?.id) {
    const prev =
      existing.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const prevIbkr =
      prev.ibkr && typeof prev.ibkr === "object" && !Array.isArray(prev.ibkr)
        ? (prev.ibkr as Record<string, unknown>)
        : {};
    const connectedAt = typeof prevIbkr.connectedAt === "string" ? prevIbkr.connectedAt : now;
    const metadata = mergeIbkrMetadata(prev, {
      ibkr: { ...emptyIbkrConnectionMeta(connectedAt), connectedAt },
    });
    await syncWriteClient(supabase)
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
    return { ok: true, accountId: existing.id, created: false };
  }

  if (!(await sessionIsUser(supabase, userId))) {
    return { ok: false, message: "Session does not match the account owner." };
  }

  const metadata = mergeIbkrMetadata({}, { ibkr: emptyIbkrConnectionMeta(now) });
  const { data, error } = await syncWriteClient(supabase)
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
  if (error || !data?.id) return { ok: false, message: error?.message ?? "Could not create IBKR account row." };
  return { ok: true, accountId: data.id, created: true };
}

export async function disconnectIbkrAccount(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
): Promise<{ ok: true; consentsHint: string } | { ok: false; message: string }> {
  const { data: account, error } = await supabase
    .from("user_broker_accounts")
    .select("id,metadata,connection_method")
    .eq("id", accountId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!account) return { ok: false, message: "IBKR account not found." };
  if (account.connection_method !== IBKR_CONNECTION_METHOD) {
    return { ok: false, message: "That account is not an IBKR MCP connection." };
  }

  const { data: secretRow } = await supabase
    .from("broker_connection_secrets")
    .select("vault_key")
    .eq("account_id", accountId)
    .eq("user_id", userId)
    .maybeSingle();

  try {
    const tokens = await loadIbkrTokens(userId, accountId);
    if (tokens?.access_token) await revokeIbkrToken(tokens.access_token, null);
    if (tokens?.refresh_token) await revokeIbkrToken(tokens.refresh_token, null);
  } catch {
    /* still clear local vault */
  }

  await deleteIbkrTokens(userId, accountId);
  const vaultKey = typeof secretRow?.vault_key === "string" ? secretRow.vault_key : "";
  if (vaultKey && vaultKey.startsWith(IBKR_TOKEN_VAULT_PREFIX)) {
    await deleteIbkrTokens(userId, accountId);
  }

  await syncWriteClient(supabase)
    .from("broker_connection_secrets")
    .delete()
    .eq("account_id", accountId)
    .eq("user_id", userId);

  const prev =
    account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? (account.metadata as Record<string, unknown>)
      : {};
  const now = new Date().toISOString();
  const metadata = mergeIbkrMetadata(prev, {
    ibkr: {
      ...emptyIbkrConnectionMeta(now),
      lastSnapshotError: "disconnected",
    },
  });

  await syncWriteClient(supabase)
    .from("user_broker_accounts")
    .update({
      provider_status: "disconnected",
      hub_status: "disconnected",
      status: "inactive",
      metadata,
    })
    .eq("id", accountId)
    .eq("user_id", userId);

  return { ok: true, consentsHint: IBKR_CONSENTS_HINT };
}
