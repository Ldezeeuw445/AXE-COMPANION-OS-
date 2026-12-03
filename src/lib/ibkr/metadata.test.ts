import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IBKR_READ_SCOPE, IBKR_SNAPSHOT_SOURCE } from "./constants";
import { emptyIbkrConnectionMeta, IBKR_METADATA_KEYS, mergeIbkrMetadata } from "./metadata";
import { IBKR_FIXTURE_LIVE_STATE, IBKR_FIXTURE_POSITIONS } from "./fixtures";

const KEPT = {
  tradingRules: { maxDailyLossPct: 4, newsTradingAllowed: true },
  tradingRulesStatedAt: "2026-11-01T00:00:00.000Z",
  accountSize: 200_000,
  tosProgramId: "tos-prog-1",
  tosAssignment: "tos-assign-1",
  tosMaxRiskPerTradePercent: 0.5,
  customUnknown: "must-survive",
  accountSummary: { balance: 1, equity: 1, currency: "EUR" },
};

describe("IBKR metadata jsonb merge", () => {
  it("preserves existing keys and only writes IBKR-owned keys", () => {
    const now = "2026-12-02T11:20:00.000Z";
    const merged = mergeIbkrMetadata(KEPT, {
      ibkr: { ...emptyIbkrConnectionMeta("2026-12-02T10:00:00.000Z"), lastSnapshotAt: now },
      liveAccountState: IBKR_FIXTURE_LIVE_STATE,
      openPositions: IBKR_FIXTURE_POSITIONS,
      ibkrAllocation: { cash: 0.2 },
      ibkrOpenOrders: [],
    });

    assert.equal(merged.customUnknown, "must-survive");
    assert.deepEqual(merged.tradingRules, KEPT.tradingRules);
    assert.equal(merged.tosProgramId, "tos-prog-1");
    assert.equal(merged.accountSize, 200_000);
    assert.deepEqual(merged.accountSummary, KEPT.accountSummary);

    const ibkr = merged.ibkr as Record<string, unknown>;
    assert.equal(ibkr.connection, "mcp");
    assert.deepEqual(ibkr.scopes, [IBKR_READ_SCOPE]);
    assert.equal(ibkr.readOnly, true);
    assert.equal(ibkr.snapshotSource, IBKR_SNAPSHOT_SOURCE);
    assert.equal(ibkr.lastSnapshotAt, now);
    assert.equal((merged.liveAccountState as { source: string }).source, "ibkr_mcp");
    assert.equal(Array.isArray(merged.openPositions), true);
    assert.equal(merged.ibkrPositions, undefined);
    assert.equal(merged.ibkrTrades, undefined);
    assert.deepEqual([...IBKR_METADATA_KEYS].sort(), [
      "ibkr",
      "ibkrAllocation",
      "ibkrOpenOrders",
      "liveAccountState",
      "openPositions",
    ]);
  });

  it("merges nested ibkr keys instead of replacing the object", () => {
    const existing = {
      ibkr: { connection: "mcp", leftoverFromGateway: true, username: "should-keep-until-overwritten" },
      keepMe: 1,
    };
    const merged = mergeIbkrMetadata(existing, {
      ibkr: emptyIbkrConnectionMeta("2026-12-02T10:00:00.000Z"),
    });
    const ibkr = merged.ibkr as Record<string, unknown>;
    assert.equal(ibkr.leftoverFromGateway, true);
    assert.equal(ibkr.connection, "mcp");
    assert.equal(ibkr.readOnly, true);
    assert.equal(ibkr.snapshotSource, IBKR_SNAPSHOT_SOURCE);
    assert.equal(merged.keepMe, 1);
  });

  it("does not drop keys when the patch omits them", () => {
    const existing = mergeIbkrMetadata(KEPT, {
      openPositions: IBKR_FIXTURE_POSITIONS,
      ibkrAllocation: { equity: 1 },
    });
    const next = mergeIbkrMetadata(existing, {
      liveAccountState: IBKR_FIXTURE_LIVE_STATE,
    });
    assert.equal((next.openPositions as unknown[]).length, IBKR_FIXTURE_POSITIONS.length);
    assert.deepEqual(next.ibkrAllocation, { equity: 1 });
    assert.equal(next.customUnknown, "must-survive");
  });
});
