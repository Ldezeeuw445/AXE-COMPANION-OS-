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
  IBKR_TRADING_MODE,
  IBKR_VAULT_PROVIDER,
} from "../constants";
import { emptyIbkrConnectionMeta, mergeIbkrMetadata } from "../metadata";
import {
  runIbkrDisconnect,
  type CloudIbkrAccountRow,
} from "../disconnectCore";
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
  accountId?: string | null,
): Promise<
  | { ok: true; accountId: string; revokedAtIbkr: boolean; consentsHint: string }
  | { ok: false; status: number; message: string }
> {
  const result = await runIbkrDisconnect(
    {
      listAccounts: async (uid, id) => {
        let q = supabase
          .from("user_broker_accounts")
          .select("id,user_id,connection_method,metadata")
          .eq("user_id", uid);
        if (id) q = q.eq("id", id);
        else q = q.eq("connection_method", IBKR_CONNECTION_METHOD);
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        return (data ?? []) as CloudIbkrAccountRow[];
      },
      loadTokens: (uid, id) => loadIbkrTokens(uid, id),
      revokeToken: (token) => revokeIbkrToken(token, null),
      deleteStoredTokens: async (uid, id) => {
        try {
          await deleteIbkrTokens(uid, id);
        } catch {
          /* already gone */
        }
      },
      deleteSecretRow: async (uid, id) => {
        await syncWriteClient(supabase)
          .from("broker_connection_secrets")
          .delete()
          .eq("account_id", id)
          .eq("user_id", uid);
      },
      updateAccountDisconnected: async (uid, id, metadata) => {
        await syncWriteClient(supabase)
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
    { userId, accountId },
  );
  if (!result.ok) return { ok: false, status: result.status, message: result.message };
  return {
    ok: true,
    accountId: result.accountId,
    revokedAtIbkr: result.revokedAtIbkr,
    consentsHint: result.consentsHint || IBKR_CONSENTS_HINT,
  };
}
