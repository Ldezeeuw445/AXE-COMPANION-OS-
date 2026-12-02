import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { syncWriteClient } from "@/lib/supabase/syncWriteClient";
import { IBKR_CONNECTION_METHOD, IBKR_SNAPSHOT_SOURCE } from "../constants";
import { emptyIbkrConnectionMeta, mergeIbkrMetadata } from "../metadata";
import { mapIbkrSnapshot } from "../snapshot";
import { assertIbkrReadTool } from "../toolAllowlist";
import { isIbkrMcpEnabled } from "../env";
import { callIbkrReadTool, openIbkrMcpSession } from "./mcpClient";
import { accessTokenForAccount } from "./tokens";

const READ_TOOL_CALLS = [
  "get_account_summary",
  "get_account_balances",
  "get_account_positions",
  "get_portfolio_allocation",
  "get_orders",
  "get_trades",
] as const;

async function callOrNull(
  session: Awaited<ReturnType<typeof openIbkrMcpSession>>,
  name: (typeof READ_TOOL_CALLS)[number],
): Promise<unknown> {
  const allowed = assertIbkrReadTool(name);
  if (!allowed.ok) throw new Error(allowed.reason);
  try {
    return await callIbkrReadTool(session, allowed.name);
  } catch {
    return null;
  }
}

export async function writeIbkrSnapshot(
  supabase: SupabaseClient,
  input: {
    userId: string;
    accountId: string;
    previousMetadata: Record<string, unknown> | null;
    mapped: ReturnType<typeof mapIbkrSnapshot>;
    nowIso: string;
    error?: string | null;
  },
): Promise<void> {
  const db = syncWriteClient(supabase);
  const prevIbkr =
    input.previousMetadata?.ibkr && typeof input.previousMetadata.ibkr === "object"
      ? (input.previousMetadata.ibkr as Record<string, unknown>)
      : {};
  const connectedAt =
    typeof prevIbkr.connectedAt === "string" ? prevIbkr.connectedAt : input.nowIso;
  const success = !input.error;
  const metadata = mergeIbkrMetadata(
    input.previousMetadata,
    success
      ? {
          ibkr: {
            ...emptyIbkrConnectionMeta(connectedAt),
            connectedAt,
            snapshotSource: IBKR_SNAPSHOT_SOURCE,
            lastSnapshotAt: input.nowIso,
            lastSnapshotError: null,
          },
          liveAccountState: input.mapped.liveAccountState,
          openPositions: input.mapped.openPositions,
          ibkrAllocation: input.mapped.ibkrAllocation,
          ibkrOpenOrders: input.mapped.ibkrOpenOrders,
        }
      : {
          ibkr: {
            ...emptyIbkrConnectionMeta(connectedAt),
            connectedAt,
            snapshotSource: IBKR_SNAPSHOT_SOURCE,
            lastSnapshotAt:
              typeof prevIbkr.lastSnapshotAt === "string" ? prevIbkr.lastSnapshotAt : null,
            lastSnapshotError: input.error ?? "snapshot_failed",
          },
        },
  );

  const patch: Record<string, unknown> = {
    metadata,
    provider_status: success ? "connected" : "degraded",
  };
  if (success) patch.last_sync_at = input.nowIso;

  const { error: upErr } = await db
    .from("user_broker_accounts")
    .update(patch)
    .eq("id", input.accountId)
    .eq("user_id", input.userId);
  if (upErr) throw new Error(upErr.message);

  if (success && input.mapped.trades.length > 0) {
    // Live unique index: broker_trades_account_external_uidx on (account_id, external_trade_id).
    const { error: tradeErr } = await db.from("broker_trades").upsert(
      input.mapped.trades.map((row) => ({ ...row, user_id: input.userId, account_id: input.accountId })),
      { onConflict: "account_id,external_trade_id" },
    );
    if (tradeErr) throw new Error(tradeErr.message);
  }
}

export async function refreshIbkrSnapshot(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isIbkrMcpEnabled()) {
    return { ok: false, message: "IBKR MCP is disabled." };
  }

  const { data: account, error } = await supabase
    .from("user_broker_accounts")
    .select("id,user_id,metadata,connection_method")
    .eq("id", accountId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!account || account.connection_method !== IBKR_CONNECTION_METHOD) {
    return { ok: false, message: "IBKR account not found." };
  }

  const prev =
    account.metadata && typeof account.metadata === "object" && !Array.isArray(account.metadata)
      ? (account.metadata as Record<string, unknown>)
      : {};
  const nowIso = new Date().toISOString();

  try {
    const accessToken = await accessTokenForAccount(userId, accountId);
    const session = await openIbkrMcpSession(accessToken);
    const [summary, balances, positions, allocation, orders, trades] = await Promise.all([
      callOrNull(session, "get_account_summary"),
      callOrNull(session, "get_account_balances"),
      callOrNull(session, "get_account_positions"),
      callOrNull(session, "get_portfolio_allocation"),
      callOrNull(session, "get_orders"),
      callOrNull(session, "get_trades"),
    ]);
    const mapped = mapIbkrSnapshot({
      summary,
      balances,
      positions,
      allocation,
      orders,
      trades,
      userId,
      accountId,
      nowIso,
    });
    await writeIbkrSnapshot(supabase, {
      userId,
      accountId,
      previousMetadata: prev,
      mapped,
      nowIso,
    });
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : "IBKR snapshot failed.";
    const mapped = mapIbkrSnapshot({ userId, accountId, nowIso });
    await writeIbkrSnapshot(supabase, {
      userId,
      accountId,
      previousMetadata: prev,
      mapped,
      nowIso,
      error: message,
    }).catch(() => undefined);
    return { ok: false, message };
  }
}

export async function refreshAllIbkrSnapshots(
  supabase: SupabaseClient,
): Promise<{ scanned: number; succeeded: number; failed: number }> {
  if (!isIbkrMcpEnabled()) return { scanned: 0, succeeded: 0, failed: 0 };
  const { data, error } = await supabase
    .from("user_broker_accounts")
    .select("id,user_id")
    .eq("connection_method", IBKR_CONNECTION_METHOD)
    .eq("provider_status", "connected")
    .limit(25);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  let succeeded = 0;
  let failed = 0;
  for (const row of rows) {
    const result = await refreshIbkrSnapshot(supabase, String(row.user_id), String(row.id));
    if (result.ok) succeeded += 1;
    else failed += 1;
  }
  return { scanned: rows.length, succeeded, failed };
}
