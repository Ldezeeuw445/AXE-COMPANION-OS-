import { IBKR_READ_SCOPE, IBKR_SNAPSHOT_SOURCE } from "./constants";
import type {
  IbkrAllocation,
  IbkrConnectionMeta,
  IbkrLiveAccountState,
  IbkrOpenOrder,
  IbkrOpenPosition,
} from "./types";

/** Clearly fake IBKR snapshot for unit tests and the local screenshot harness. Never a public route. */
export const IBKR_FIXTURE_CONNECTED_AT = "2026-12-02T10:00:00.000Z";
export const IBKR_FIXTURE_SNAPSHOT_AT = "2026-12-02T11:20:00.000Z";

export const IBKR_FIXTURE_META: IbkrConnectionMeta = {
  connection: "mcp",
  scopes: [IBKR_READ_SCOPE],
  readOnly: true,
  snapshotSource: IBKR_SNAPSHOT_SOURCE,
  connectedAt: IBKR_FIXTURE_CONNECTED_AT,
  lastSnapshotAt: IBKR_FIXTURE_SNAPSHOT_AT,
  lastSnapshotError: null,
};

export const IBKR_FIXTURE_LIVE_STATE: IbkrLiveAccountState = {
  netLiquidation: 248_650.42,
  totalCash: 61_220.18,
  buyingPower: 122_440.36,
  equity: 248_650.42,
  balance: 248_650.42,
  currency: "USD",
  updatedAt: IBKR_FIXTURE_SNAPSHOT_AT,
  source: IBKR_SNAPSHOT_SOURCE,
};

export const IBKR_FIXTURE_POSITIONS: IbkrOpenPosition[] = [
  {
    id: "fixture-aapl",
    symbol: "AAPL",
    assetClass: "equity",
    side: "long",
    quantity: 120,
    avgPrice: 187.4,
    marketPrice: 198.22,
    marketValue: 23_786.4,
    unrealizedPnl: 1_298.4,
    currency: "USD",
  },
  {
    id: "fixture-es",
    symbol: "ES",
    assetClass: "future",
    side: "short",
    quantity: 1,
    avgPrice: 6024.5,
    marketPrice: 6011.25,
    marketValue: -30_056.25,
    unrealizedPnl: 662.5,
    currency: "USD",
  },
  {
    id: "fixture-eurusd",
    symbol: "EUR.USD",
    assetClass: "forex",
    side: "long",
    quantity: 50_000,
    avgPrice: 1.0832,
    marketPrice: 1.0864,
    marketValue: 54_320,
    unrealizedPnl: 160,
    currency: "USD",
  },
];

export const IBKR_FIXTURE_ALLOCATION: IbkrAllocation = {
  equity: 0.48,
  future: 0.22,
  forex: 0.12,
  cash: 0.18,
  note: "FIXTURE — not a live IBKR account",
};

export const IBKR_FIXTURE_OPEN_ORDERS: IbkrOpenOrder[] = [
  {
    id: "fixture-order-1",
    symbol: "NVDA",
    side: "buy",
    orderType: "limit",
    quantity: 10,
    limitPrice: 118.5,
    status: "Submitted",
    currency: "USD",
  },
];

export const IBKR_FIXTURE_ACCOUNT_LABEL = "IBKR · fixture (read-only)";

export const IBKR_FIXTURE_METADATA: Record<string, unknown> = {
  ibkr: IBKR_FIXTURE_META,
  liveAccountState: IBKR_FIXTURE_LIVE_STATE,
  openPositions: IBKR_FIXTURE_POSITIONS,
  ibkrAllocation: IBKR_FIXTURE_ALLOCATION,
  ibkrOpenOrders: IBKR_FIXTURE_OPEN_ORDERS,
  fixture: true,
  fixtureNotice: "Mocked IBKR MCP snapshot — no live login",
};
