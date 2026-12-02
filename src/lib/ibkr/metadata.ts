import { IBKR_READ_SCOPE, IBKR_SNAPSHOT_SOURCE } from "./constants";
import type { IbkrConnectionMeta, IbkrMetadataPatch } from "./types";

/** Keys Phase 1 is allowed to write on user_broker_accounts.metadata. */
export const IBKR_METADATA_KEYS = [
  "ibkr",
  "liveAccountState",
  "openPositions",
  "ibkrAllocation",
  "ibkrOpenOrders",
] as const;

export type IbkrMetadataKey = (typeof IBKR_METADATA_KEYS)[number];

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? { ...(value as Record<string, unknown>) }
    : {};
}

export function emptyIbkrConnectionMeta(nowIso: string): IbkrConnectionMeta {
  return {
    connection: "mcp",
    scopes: [IBKR_READ_SCOPE],
    readOnly: true,
    snapshotSource: IBKR_SNAPSHOT_SOURCE,
    connectedAt: nowIso,
    lastSnapshotAt: null,
    lastSnapshotError: null,
  };
}

/**
 * jsonb-merge of only IBKR-owned keys. Existing metadata (trading rules,
 * tosProgramId, MT5 leftovers on a reused row, etc.) is preserved.
 *
 * Nested `ibkr` is also merged so we never wipe keys we do not own inside it.
 */
export function mergeIbkrMetadata(
  existing: Record<string, unknown> | null | undefined,
  patch: IbkrMetadataPatch,
): Record<string, unknown> {
  const next = rec(existing);

  if (patch.ibkr) {
    const prevIbkr = rec(next.ibkr);
    next.ibkr = {
      ...prevIbkr,
      ...patch.ibkr,
      connection: "mcp",
      scopes: [IBKR_READ_SCOPE],
      readOnly: true,
      snapshotSource: IBKR_SNAPSHOT_SOURCE,
    };
  }
  if (patch.liveAccountState !== undefined) next.liveAccountState = patch.liveAccountState;
  if (patch.openPositions !== undefined) next.openPositions = patch.openPositions;
  if (patch.ibkrAllocation !== undefined) next.ibkrAllocation = patch.ibkrAllocation;
  if (patch.ibkrOpenOrders !== undefined) next.ibkrOpenOrders = patch.ibkrOpenOrders;

  return next;
}

export function ibkrMetadataPatchKeys(patch: IbkrMetadataPatch): IbkrMetadataKey[] {
  return IBKR_METADATA_KEYS.filter((key) => patch[key] !== undefined);
}
