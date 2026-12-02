import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readAccountSnapshot,
  reconcileAccountLedger,
  TRADING_OS_C1_CAVEAT,
} from "./reconcileAccountLedger";

describe("reconcileAccountLedger", () => {
  it("adds stored trades with signed fees and refuses to invent a cash ledger", () => {
    const ledger = reconcileAccountLedger({
      accountId: "acct-1",
      trades: [
        { pnl: 100, fees: -6 },
        { pnl: -20, fees: -1 },
      ],
      snapshot: { balance: 10400, equity: 10390, currency: "USD" },
    });
    assert.equal(ledger.netPnl, 73);
    assert.equal(ledger.balance, 10400);
    assert.equal(ledger.hasBothViews, true);
    assert.equal(ledger.canReconcileToBalance, false);
    assert.equal(ledger.caveat, TRADING_OS_C1_CAVEAT);
  });

  it("reads MetaApi accountSummary from metadata without assuming deposits", () => {
    const snap = readAccountSnapshot({
      accountSummary: { balance: "2500.5", equity: 2490, currency: "eur" },
    });
    assert.equal(snap.balance, 2500.5);
    assert.equal(snap.equity, 2490);
    assert.equal(snap.currency, "EUR");
    assert.deepEqual(readAccountSnapshot({}), {
      balance: null,
      equity: null,
      currency: null,
    });
  });

  it("reads IBKR liveAccountState when accountSummary is absent", () => {
    const snap = readAccountSnapshot({
      liveAccountState: {
        netLiquidation: 248650.42,
        equity: 248650.42,
        balance: 61220.18,
        currency: "usd",
        source: "ibkr_mcp",
      },
    });
    assert.equal(snap.equity, 248650.42);
    assert.equal(snap.balance, 61220.18);
    assert.equal(snap.currency, "USD");
  });

  it("keeps existing MT5 snapshots identical when liveAccountState matches accountSummary", () => {
    const mt5SummaryOnly = [
      { accountSummary: { balance: 10_000, equity: 9_850, currency: "USD" } },
      { accountSummary: { balance: 25_400.5, equity: 25_100, currency: "EUR" } },
      { accountSummary: { balance: 8_200, equity: 8_200, currency: "GBP" } },
      { accountSummary: { balance: 51_000, equity: 49_750, currency: "USD" } },
      { accountSummary: { balance: 3_330.25, equity: 3_210.1, currency: "USD" } },
    ];
    for (const row of mt5SummaryOnly) {
      const snap = readAccountSnapshot(row);
      assert.equal(snap.balance, row.accountSummary.balance);
      assert.equal(snap.equity, row.accountSummary.equity);
      assert.equal(snap.currency, row.accountSummary.currency);
    }

    const mt5Both = [
      {
        accountSummary: { balance: 12_500, equity: 12_410, currency: "USD" },
        liveAccountState: { balance: 12_500, equity: 12_410, currency: "USD", source: "mt5" },
      },
      {
        accountSummary: { balance: 88_000, equity: 87_250, currency: "USD" },
        liveAccountState: { balance: 88_000, equity: 87_250, currency: "USD" },
      },
    ];
    for (const row of mt5Both) {
      const fromSummary = readAccountSnapshot({ accountSummary: row.accountSummary });
      const fromBoth = readAccountSnapshot(row);
      assert.deepEqual(fromBoth, fromSummary);
      assert.equal(fromBoth.balance, row.liveAccountState.balance);
      assert.equal(fromBoth.equity, row.liveAccountState.equity);
    }
  });
});
