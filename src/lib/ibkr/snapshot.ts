import { IBKR_SNAPSHOT_SOURCE, IBKR_TRADE_SNAPSHOT_LIMIT } from "./constants";
import type {
  IbkrAllocation,
  IbkrBrokerTradeRow,
  IbkrLiveAccountState,
  IbkrOpenOrder,
  IbkrOpenPosition,
  IbkrSideLongShort,
  IbkrTradeSide,
} from "./types";

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function unwrapMcpResult(raw: unknown): unknown {
  if (raw == null) return raw;
  if (Array.isArray(raw)) return raw;
  const obj = rec(raw);
  if (typeof obj.text === "string") {
    try {
      return JSON.parse(obj.text);
    } catch {
      return raw;
    }
  }
  if (Array.isArray(obj.content)) {
    const texts = obj.content
      .map((c) => rec(c))
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => String(c.text));
    if (texts.length === 1) {
      try {
        return JSON.parse(texts[0]);
      } catch {
        return texts[0];
      }
    }
  }
  if (obj.structuredContent) return obj.structuredContent;
  if (obj.result) return unwrapMcpResult(obj.result);
  if (obj.data) return unwrapMcpResult(obj.data);
  return raw;
}

function asList(value: unknown): Record<string, unknown>[] {
  const unwrapped = unwrapMcpResult(value);
  if (Array.isArray(unwrapped)) {
    return unwrapped.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
  }
  const obj = rec(unwrapped);
  for (const key of [
    "positions",
    "accountPositions",
    "trades",
    "executions",
    "orders",
    "openOrders",
    "balances",
    "accounts",
    "items",
    "rows",
  ]) {
    const inner = obj[key];
    if (Array.isArray(inner)) {
      return inner.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
    }
  }
  if (Object.keys(obj).length > 0) return [obj];
  return [];
}

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const n = Number(value.replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t : null;
}

function pick(obj: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    if (obj[key] != null && obj[key] !== "") return obj[key];
    const lower = key.toLowerCase();
    for (const [k, v] of Object.entries(obj)) {
      if (k.toLowerCase() === lower && v != null && v !== "") return v;
    }
  }
  return undefined;
}

function flattenSummary(raw: unknown): Record<string, unknown> {
  const unwrapped = unwrapMcpResult(raw);
  const rows = asList(unwrapped);
  if (rows.length === 0) return rec(unwrapped);
  const out: Record<string, unknown> = { ...rec(unwrapped) };
  for (const row of rows) {
    const tag = str(pick(row, ["tag", "key", "name", "field", "indicatorName"]));
    const value = pick(row, ["value", "amount", "quantity", "numericValue"]);
    if (tag && value != null) out[tag] = value;
    Object.assign(out, row);
  }
  return out;
}

export function mapAssetClass(secType: string | null | undefined): string {
  const s = (secType ?? "").trim().toUpperCase();
  if (!s) return "unknown";
  if (s === "STK" || s === "STOCK" || s === "EQUITY" || s === "ETF") return "equity";
  if (s === "OPT" || s === "OPTION" || s === "FOP") return "option";
  if (s === "FUT" || s === "FUTURE" || s === "FUTURES") return "future";
  if (s === "CASH" || s === "FX" || s === "FOREX" || s === "CMDTY") return "forex";
  if (s === "CRYPTO" || s === "CRYPTOCURRENCY") return "crypto";
  if (s === "BOND" || s === "BILL" || s === "WAR") return "other";
  return s.toLowerCase();
}

export function positionSide(quantity: number): IbkrSideLongShort {
  return quantity < 0 ? "short" : "long";
}

export function mapIbkrLiveAccountState(
  summaryRaw: unknown,
  balancesRaw: unknown,
  nowIso: string,
): IbkrLiveAccountState {
  const summary = flattenSummary(summaryRaw);
  const balances = flattenSummary(balancesRaw);
  const merged = { ...balances, ...summary };

  const netLiquidation = num(
    pick(merged, ["netLiquidation", "NetLiquidation", "netliquidation", "NetLiquidationByCurrency"]),
  );
  const totalCash = num(pick(merged, ["totalCash", "TotalCashValue", "totalCashValue", "cash", "TotalCash"]));
  const buyingPower = num(pick(merged, ["buyingPower", "BuyingPower", "availableFunds", "AvailableFunds"]));
  const equity = num(
    pick(merged, ["equity", "EquityWithLoanValue", "netLiquidation", "NetLiquidation", "nlv"]),
  );
  const balance = num(pick(merged, ["balance", "TotalCashValue", "cashBalance", "CashBalance", "totalCash"]));
  const currency =
    str(pick(merged, ["currency", "Currency", "baseCurrency", "BaseCurrency"]))?.toUpperCase() ?? "USD";

  return {
    netLiquidation: netLiquidation ?? equity,
    totalCash: totalCash ?? balance,
    buyingPower,
    equity: equity ?? netLiquidation,
    balance: balance ?? totalCash ?? netLiquidation ?? equity,
    currency,
    updatedAt: nowIso,
    source: IBKR_SNAPSHOT_SOURCE,
  };
}

export function mapIbkrOpenPositions(raw: unknown): IbkrOpenPosition[] {
  return asList(raw)
    .map((row, index) => {
      const qty =
        num(pick(row, ["quantity", "position", "Position", "shares", "qty", "size", "contractQty"])) ?? 0;
      const symbol = str(pick(row, ["symbol", "Symbol", "ticker", "contractDesc", "localSymbol"])) ?? "";
      const secType = str(pick(row, ["secType", "assetClass", "instrumentType", "asset_class", "sec_type"]));
      const id =
        str(pick(row, ["id", "conid", "conId", "contractId", "positionId"])) ??
        `${symbol || "pos"}:${index}`;
      return {
        id,
        symbol,
        assetClass: mapAssetClass(secType),
        side: positionSide(qty),
        quantity: Math.abs(qty),
        avgPrice: num(pick(row, ["avgPrice", "avgCost", "averageCost", "AvgCost", "avg_cost"])),
        marketPrice: num(pick(row, ["marketPrice", "mktPrice", "last", "markPrice", "MarketPrice"])),
        marketValue: num(pick(row, ["marketValue", "mktValue", "MarketValue", "positionValue"])),
        unrealizedPnl: num(
          pick(row, ["unrealizedPnl", "unrealizedPNL", "unrealizedPnl", "UnrealizedPnL", "pnl"]),
        ),
        currency: str(pick(row, ["currency", "Currency"]))?.toUpperCase() ?? null,
      } satisfies IbkrOpenPosition;
    })
    .filter((p) => p.symbol && p.quantity > 0);
}

export function mapIbkrAllocation(raw: unknown): IbkrAllocation {
  const unwrapped = unwrapMcpResult(raw);
  const obj = rec(unwrapped);
  if (obj.allocation && typeof obj.allocation === "object" && !Array.isArray(obj.allocation)) {
    return rec(obj.allocation);
  }
  if (obj.byAssetClass && typeof obj.byAssetClass === "object") return rec(obj.byAssetClass);
  if (Array.isArray(unwrapped)) {
    const byKey: Record<string, unknown> = {};
    for (const row of asList(unwrapped)) {
      const key = str(pick(row, ["assetClass", "group", "name", "tag", "category"]));
      if (key) byKey[key] = pick(row, ["percent", "weight", "value", "allocation", "amount"]) ?? row;
    }
    return byKey;
  }
  return obj;
}

export function mapIbkrOpenOrders(raw: unknown): IbkrOpenOrder[] {
  return asList(raw).map((row, index) => {
    const symbol = str(pick(row, ["symbol", "Symbol", "ticker", "localSymbol"])) ?? "";
    return {
      id: str(pick(row, ["id", "orderId", "permId", "order_id"])) ?? `${symbol || "order"}:${index}`,
      symbol,
      side: str(pick(row, ["side", "action", "buySell"]))?.toLowerCase() ?? null,
      orderType: str(pick(row, ["orderType", "type", "order_type"])) ?? null,
      quantity: num(pick(row, ["quantity", "qty", "totalQuantity", "remaining"])),
      limitPrice: num(pick(row, ["limitPrice", "lmtPrice", "price"])),
      status: str(pick(row, ["status", "orderStatus"])) ?? null,
      currency: str(pick(row, ["currency", "Currency"]))?.toUpperCase() ?? null,
    };
  });
}

function mapTradeSide(raw: unknown): IbkrTradeSide | null {
  const s = str(raw)?.toLowerCase();
  if (!s) return null;
  if (s === "buy" || s === "bot" || s === "b" || s === "long") return "buy";
  if (s === "sell" || s === "sld" || s === "s" || s === "short") return "sell";
  return null;
}

function tradeTime(row: Record<string, unknown>): number {
  const raw = pick(row, ["close_time", "closeTime", "time", "tradeTime", "dateTime", "executedAt", "open_time"]);
  const t = typeof raw === "string" || typeof raw === "number" ? Date.parse(String(raw)) : NaN;
  return Number.isFinite(t) ? t : 0;
}

export function mapIbkrBrokerTrades(
  raw: unknown,
  userId: string,
  accountId: string,
  limit = IBKR_TRADE_SNAPSHOT_LIMIT,
): IbkrBrokerTradeRow[] {
  const rows = asList(raw)
    .map((row, index) => {
      const side = mapTradeSide(pick(row, ["side", "action", "buySell", "bs"]));
      const symbol = str(pick(row, ["symbol", "Symbol", "ticker", "localSymbol"])) ?? "";
      const rawExternal =
        str(pick(row, ["external_trade_id", "execId", "executionId", "tradeId", "id", "fillId", "permId"])) ??
        `${symbol}:${index}`;
      const external = rawExternal.startsWith("ibkr:") ? rawExternal : `ibkr:${rawExternal}`;
      const closeTime =
        str(pick(row, ["close_time", "closeTime", "time", "tradeTime", "dateTime", "executedAt"])) ?? null;
      const openTime = str(pick(row, ["open_time", "openTime", "orderTime"])) ?? closeTime;
      const price = num(pick(row, ["close_price", "price", "avgPrice", "fillPrice", "tradePrice"]));
      return {
        user_id: userId,
        account_id: accountId,
        external_trade_id: external,
        symbol,
        side,
        volume: num(pick(row, ["volume", "qty", "quantity", "shares", "size"])) ?? 0,
        open_time: openTime,
        close_time: closeTime,
        open_price: num(pick(row, ["open_price", "openPrice", "avgCost"])) ?? price,
        close_price: price,
        pnl: num(pick(row, ["pnl", "realizedPnl", "realizedPNL", "profit"])),
        fees: num(pick(row, ["fees", "commission", "comm", "fee"])),
        raw: row,
        _sort: tradeTime(row),
      };
    })
    .filter((row): row is typeof row & { side: IbkrTradeSide } => Boolean(row.symbol && row.side));

  rows.sort((a, b) => b._sort - a._sort);
  return rows.slice(0, limit).map(({ _sort, ...row }) => {
    void _sort;
    return row;
  });
}

export type IbkrSnapshotMaps = {
  liveAccountState: IbkrLiveAccountState;
  openPositions: IbkrOpenPosition[];
  ibkrAllocation: IbkrAllocation;
  ibkrOpenOrders: IbkrOpenOrder[];
  trades: IbkrBrokerTradeRow[];
};

export function mapIbkrSnapshot(input: {
  summary?: unknown;
  balances?: unknown;
  positions?: unknown;
  allocation?: unknown;
  orders?: unknown;
  trades?: unknown;
  userId: string;
  accountId: string;
  nowIso?: string;
}): IbkrSnapshotMaps {
  const nowIso = input.nowIso ?? new Date().toISOString();
  return {
    liveAccountState: mapIbkrLiveAccountState(input.summary, input.balances, nowIso),
    openPositions: mapIbkrOpenPositions(input.positions),
    ibkrAllocation: mapIbkrAllocation(input.allocation),
    ibkrOpenOrders: mapIbkrOpenOrders(input.orders),
    trades: mapIbkrBrokerTrades(input.trades, input.userId, input.accountId),
  };
}
