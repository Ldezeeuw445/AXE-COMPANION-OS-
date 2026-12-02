import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IBKR_TRADE_SNAPSHOT_LIMIT } from "./constants";
import {
  mapIbkrAllocation,
  mapIbkrBrokerTrades,
  mapIbkrLiveAccountState,
  mapIbkrOpenOrders,
  mapIbkrOpenPositions,
  mapIbkrSnapshot,
} from "./snapshot";

const NOW = "2026-12-02T11:20:00.000Z";

describe("IBKR snapshot mapping", () => {
  it("maps account summary tags onto liveAccountState", () => {
    const state = mapIbkrLiveAccountState(
      [
        { tag: "NetLiquidation", value: "248650.42" },
        { tag: "TotalCashValue", value: "61220.18" },
        { tag: "BuyingPower", value: "122440.36" },
        { tag: "Currency", value: "USD" },
      ],
      { CashBalance: 61220.18 },
      NOW,
    );
    assert.equal(state.source, "ibkr_mcp");
    assert.equal(state.updatedAt, NOW);
    assert.equal(state.netLiquidation, 248650.42);
    assert.equal(state.totalCash, 61220.18);
    assert.equal(state.buyingPower, 122440.36);
    assert.equal(state.currency, "USD");
    assert.equal(state.equity, 248650.42);
    assert.equal(state.balance, 61220.18);
  });

  it("maps positions onto the shared openPositions contract", () => {
    const positions = mapIbkrOpenPositions([
      {
        conid: "265598",
        symbol: "AAPL",
        secType: "STK",
        position: 120,
        avgCost: 187.4,
        marketPrice: 198.22,
        marketValue: 23786.4,
        unrealizedPNL: 1298.4,
        currency: "USD",
      },
      {
        symbol: "ES",
        secType: "FUT",
        position: -1,
        avgCost: 6024.5,
        mktPrice: 6011.25,
        unrealizedPnl: 662.5,
        currency: "USD",
      },
    ]);
    assert.equal(positions.length, 2);
    assert.deepEqual(
      Object.keys(positions[0]).sort(),
      [
        "assetClass",
        "avgPrice",
        "currency",
        "id",
        "marketPrice",
        "marketValue",
        "quantity",
        "side",
        "symbol",
        "unrealizedPnl",
      ],
    );
    assert.equal(positions[0].side, "long");
    assert.equal(positions[0].assetClass, "equity");
    assert.equal(positions[1].side, "short");
    assert.equal(positions[1].quantity, 1);
    assert.equal(positions[1].assetClass, "future");
  });

  it("maps trades onto broker_trades rows, buy/sell only, bounded to 50", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({
      execId: `ex-${i}`,
      symbol: "AAPL",
      side: i % 2 === 0 ? "BOT" : "SLD",
      qty: 10,
      price: 100 + i,
      time: `2026-11-${String((i % 27) + 1).padStart(2, "0")}T12:00:00Z`,
      commission: -1.2,
    }));
    const rows = mapIbkrBrokerTrades(many, "user-1", "acct-1");
    assert.equal(rows.length, IBKR_TRADE_SNAPSHOT_LIMIT);
    assert.ok(rows.every((r) => r.side === "buy" || r.side === "sell"));
    assert.ok(rows.every((r) => r.user_id === "user-1" && r.account_id === "acct-1"));
    assert.ok(rows.every((r) => r.external_trade_id.startsWith("ibkr:")));
    const ids = new Set(rows.map((r) => r.external_trade_id));
    assert.equal(ids.size, rows.length);
  });

  it("unwraps MCP text content and maps allocation plus open orders", () => {
    const allocation = mapIbkrAllocation({
      content: [{ type: "text", text: JSON.stringify({ equity: 0.5, cash: 0.5 }) }],
    });
    assert.equal(allocation.equity, 0.5);
    const orders = mapIbkrOpenOrders({
      orders: [{ orderId: "1", symbol: "NVDA", action: "BUY", orderType: "LMT", totalQuantity: 10, lmtPrice: 118.5, status: "Submitted" }],
    });
    assert.equal(orders[0].symbol, "NVDA");
    assert.equal(orders[0].quantity, 10);
  });

  it("does not emit ibkrPositions or ibkrTrades keys", () => {
    const mapped = mapIbkrSnapshot({
      summary: { NetLiquidation: 1, Currency: "USD" },
      positions: [{ symbol: "AAPL", position: 1, secType: "STK" }],
      trades: [{ execId: "x", symbol: "AAPL", side: "buy", qty: 1, time: NOW }],
      userId: "u",
      accountId: "a",
      nowIso: NOW,
    });
    assert.equal("ibkrPositions" in mapped, false);
    assert.equal("ibkrTrades" in mapped, false);
    assert.ok(Array.isArray(mapped.openPositions));
    assert.ok(Array.isArray(mapped.trades));
  });
});
