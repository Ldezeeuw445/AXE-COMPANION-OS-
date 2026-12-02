import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  disconnectHttpGuard,
  disconnectedIbkrMetadata,
  ibkrMcpFlagEnabled,
  ibkrTokenVaultName,
  runIbkrDisconnect,
  selectCloudIbkrAccount,
  type CloudIbkrAccountRow,
  type IbkrDisconnectDeps,
} from "./disconnectCore";

const USER = "user-1";
const OTHER = "user-2";
const IBKR_A: CloudIbkrAccountRow = {
  id: "acct-ibkr-a",
  user_id: USER,
  connection_method: "cloud_ibkr",
  metadata: {
    tradingRules: { maxDailyLossPct: 4 },
    ibkr: { connection: "mcp", readOnly: true, lastSnapshotAt: "2026-12-02T11:00:00.000Z" },
    openPositions: [{ symbol: "AAPL" }],
  },
};
const IBKR_B: CloudIbkrAccountRow = {
  id: "acct-ibkr-b",
  user_id: USER,
  connection_method: "cloud_ibkr",
  metadata: { ibkr: { connection: "mcp" } },
};
const MT5: CloudIbkrAccountRow = {
  id: "acct-mt5",
  user_id: USER,
  connection_method: "cloud_mt5",
  metadata: { accountSummary: { balance: 1 } },
};
const OTHER_IBKR: CloudIbkrAccountRow = {
  id: "acct-other",
  user_id: OTHER,
  connection_method: "cloud_ibkr",
  metadata: {},
};

const NOW = "2026-12-02T12:00:00.000Z";

function mockDeps(overrides: Partial<IbkrDisconnectDeps> & Pick<IbkrDisconnectDeps, "listAccounts">): {
  deps: IbkrDisconnectDeps;
  deletedTokens: string[];
  deletedSecretRows: string[];
  updates: Array<{ userId: string; accountId: string; metadata: Record<string, unknown> }>;
  revokes: string[];
} {
  const deletedTokens: string[] = [];
  const deletedSecretRows: string[] = [];
  const updates: Array<{ userId: string; accountId: string; metadata: Record<string, unknown> }> = [];
  const revokes: string[] = [];
  const deps: IbkrDisconnectDeps = {
    loadTokens: async () => ({ access_token: "access-1", refresh_token: "refresh-1" }),
    revokeToken: async (token) => {
      revokes.push(token);
      return true;
    },
    deleteStoredTokens: async (userId, accountId) => {
      deletedTokens.push(`${userId}:${accountId}`);
    },
    deleteSecretRow: async (userId, accountId) => {
      deletedSecretRows.push(`${userId}:${accountId}`);
    },
    updateAccountDisconnected: async (userId, accountId, metadata) => {
      updates.push({ userId, accountId, metadata });
    },
    now: () => NOW,
    ...overrides,
  };
  return { deps, deletedTokens, deletedSecretRows, updates, revokes };
}

describe("IBKR disconnect HTTP guard", () => {
  it("returns 405 for the wrong method", () => {
    const r = disconnectHttpGuard({ method: "GET", enabled: true, jwt: "tok" });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 405);
  });

  it("returns 404 when the feature flag is off", () => {
    assert.equal(ibkrMcpFlagEnabled(undefined), false);
    assert.equal(ibkrMcpFlagEnabled("false"), false);
    assert.equal(ibkrMcpFlagEnabled("true"), true);
    const r = disconnectHttpGuard({ method: "POST", enabled: false, jwt: "tok" });
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.status, 404);
      assert.match(r.message, /not enabled/i);
    }
  });

  it("returns 401 when the JWT is missing", () => {
    const r = disconnectHttpGuard({ method: "POST", enabled: true, jwt: "" });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 401);
  });
});

describe("selectCloudIbkrAccount", () => {
  it("uses the user's single cloud_ibkr row when account_id is omitted", () => {
    const r = selectCloudIbkrAccount({ userId: USER, rows: [IBKR_A, MT5] });
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.account.id, "acct-ibkr-a");
  });

  it("returns 409 when the user has multiple cloud_ibkr rows and no account_id", () => {
    const r = selectCloudIbkrAccount({ userId: USER, rows: [IBKR_A, IBKR_B] });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 409);
  });

  it("returns 404 for a missing account", () => {
    const r = selectCloudIbkrAccount({ userId: USER, accountId: "missing", rows: [IBKR_A] });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 404);
  });

  it("returns 404 for another user's account id (never trust body user_id)", () => {
    const r = selectCloudIbkrAccount({
      userId: USER,
      accountId: OTHER_IBKR.id,
      rows: [IBKR_A],
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 404);
  });

  it("returns 422 when the owned row is not cloud_ibkr", () => {
    const r = selectCloudIbkrAccount({ userId: USER, accountId: MT5.id, rows: [MT5, IBKR_A] });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 422);
  });
});

describe("runIbkrDisconnect", () => {
  it("revokes tokens, deletes the secret store + pointer, and marks the row disconnected", async () => {
    const { deps, deletedTokens, deletedSecretRows, updates, revokes } = mockDeps({
      listAccounts: async () => [IBKR_A],
    });
    const result = await runIbkrDisconnect(deps, { userId: USER, accountId: IBKR_A.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.accountId, IBKR_A.id);
    assert.equal(result.revokedAtIbkr, true);
    assert.equal(result.consentsHint.includes("Client Portal"), true);
    assert.deepEqual(revokes, ["access-1", "refresh-1"]);
    assert.deepEqual(deletedTokens, [`${USER}:${IBKR_A.id}`]);
    assert.deepEqual(deletedSecretRows, [`${USER}:${IBKR_A.id}`]);
    assert.equal(updates.length, 1);
    const ibkr = updates[0].metadata.ibkr as Record<string, unknown>;
    assert.equal(ibkr.connection, "disconnected");
    assert.equal(ibkr.readOnly, true);
    assert.equal(updates[0].metadata.tradingRules, IBKR_A.metadata?.tradingRules);
    assert.equal(Array.isArray(updates[0].metadata.openPositions), true);
    assert.equal(ibkrTokenVaultName(USER, IBKR_A.id), `ibkr_mcp_tokens_${USER}_${IBKR_A.id}`);
  });

  it("still cleans up locally when IBKR revoke fails", async () => {
    const { deps, deletedTokens, deletedSecretRows, updates, revokes } = mockDeps({
      listAccounts: async () => [IBKR_A],
      revokeToken: async (token) => {
        revokes.push(token);
        return false;
      },
    });
    const result = await runIbkrDisconnect(deps, { userId: USER });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.revokedAtIbkr, false);
    assert.equal(deletedTokens.length, 1);
    assert.equal(deletedSecretRows.length, 1);
    assert.equal(updates.length, 1);
    assert.equal(revokes.length, 2);
  });

  it("cleans up locally when revoke throws", async () => {
    const { deps, deletedTokens, updates } = mockDeps({
      listAccounts: async () => [IBKR_A],
      revokeToken: async () => {
        throw new Error("network");
      },
    });
    const result = await runIbkrDisconnect(deps, { userId: USER, accountId: IBKR_A.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.revokedAtIbkr, false);
    assert.equal(deletedTokens.length, 1);
    assert.equal(updates.length, 1);
  });

  it("does not mutate rows on 409 / 404 / 422", async () => {
    const { deps, deletedTokens, updates } = mockDeps({
      listAccounts: async () => [IBKR_A, IBKR_B],
    });
    const many = await runIbkrDisconnect(deps, { userId: USER });
    assert.equal(many.ok, false);
    if (!many.ok) assert.equal(many.status, 409);

    const missing = await runIbkrDisconnect(deps, { userId: USER, accountId: "nope" });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.status, 404);

    const { deps: mt5Deps, deletedTokens: d2, updates: u2 } = mockDeps({
      listAccounts: async () => [MT5],
    });
    const wrongKind = await runIbkrDisconnect(mt5Deps, { userId: USER, accountId: MT5.id });
    assert.equal(wrongKind.ok, false);
    if (!wrongKind.ok) assert.equal(wrongKind.status, 422);

    assert.equal(deletedTokens.length, 0);
    assert.equal(updates.length, 0);
    assert.equal(d2.length, 0);
    assert.equal(u2.length, 0);
  });
});

describe("disconnectedIbkrMetadata", () => {
  it("merges ibkr.connection=disconnected without dropping sibling keys", () => {
    const next = disconnectedIbkrMetadata(
      { keep: 1, ibkr: { connection: "mcp", connectedAt: "t0", leftover: true } },
      NOW,
    );
    assert.equal(next.keep, 1);
    const ibkr = next.ibkr as Record<string, unknown>;
    assert.equal(ibkr.connection, "disconnected");
    assert.equal(ibkr.readOnly, true);
    assert.equal(ibkr.connectedAt, "t0");
    assert.equal(ibkr.leftover, true);
    assert.equal(ibkr.disconnectedAt, NOW);
  });
});
