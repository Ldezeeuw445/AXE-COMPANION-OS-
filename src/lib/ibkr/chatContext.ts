import { IBKR_CONNECTION_METHOD, IBKR_READ_ONLY_LABEL } from "./constants";
import { isIbkrMcpEnabled } from "./env";
import type { IbkrLiveAccountState, IbkrOpenPosition } from "./types";

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function money(currency: string | null | undefined, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const ccy = currency || "USD";
  return `${ccy} ${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function isIbkrReadOnlyAccount(account: {
  provider?: string | null;
  connectionMethod?: string | null;
  connection_method?: string | null;
} | null | undefined): boolean {
  if (!account) return false;
  const method = account.connectionMethod ?? account.connection_method ?? "";
  return account.provider === "ibkr" || method === IBKR_CONNECTION_METHOD;
}

export function ibkrReadOnlyPromptBlock(input: {
  label?: string | null;
  liveAccountState?: IbkrLiveAccountState | Record<string, unknown> | null;
  openPositions?: IbkrOpenPosition[] | null;
}): string | null {
  if (!isIbkrMcpEnabled()) return null;
  const state = rec(input.liveAccountState);
  const positions = Array.isArray(input.openPositions) ? input.openPositions : [];
  const currency = typeof state.currency === "string" ? state.currency : "USD";
  const name = input.label ? ` (${input.label})` : "";
  const lines = [
    `${IBKR_READ_ONLY_LABEL}${name}`,
    `Net liquidation: ${money(currency, Number(state.netLiquidation))}   Cash: ${money(currency, Number(state.totalCash))}   Buying power: ${money(currency, Number(state.buyingPower))}`,
    `Equity: ${money(currency, Number(state.equity))}   Balance: ${money(currency, Number(state.balance))}`,
  ];
  if (positions.length > 0) {
    lines.push(
      `Open positions (${positions.length}): ` +
        positions
          .slice(0, 12)
          .map((p) => `${p.symbol} ${p.side} ${p.quantity}`)
          .join(" · "),
    );
  }
  lines.push(
    "This IBKR connection is READ-ONLY. You cannot place, stage, or submit orders. Never offer to trade or prepare an order instruction.",
  );
  return `\n${lines.join("\n")}`;
}
