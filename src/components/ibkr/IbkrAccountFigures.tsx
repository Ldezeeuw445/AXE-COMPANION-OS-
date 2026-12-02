import type { AccountLedger } from "@/lib/account/reconcileAccountLedger";
import { formatSignedMoney } from "@/lib/journal/tradePnl";

function money(currency: string | null | undefined, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const amount = value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency || "USD"} ${amount}`;
}

/** Snapshot figures for a read-only IBKR account. Hide empty realized P&L. */
export function IbkrAccountFigures({ ledger }: { ledger: Pick<AccountLedger, "equity" | "balance" | "currency" | "tradeCount" | "netPnl" | "wins" | "losses" | "fees"> }) {
  const equity = ledger.equity ?? ledger.balance;
  const showBalanceApart =
    ledger.balance != null && ledger.equity != null && ledger.balance !== ledger.equity;
  return (
    <div data-testid="ibkr-account-figures">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-white/35">Equity</span>
        <span className="font-mono font-semibold tabular-nums text-white">{money(ledger.currency, equity)}</span>
      </div>
      {showBalanceApart ? (
        <div className="mt-1 flex items-center justify-between text-[10px] text-white/35">
          <span>Balance</span>
          <span className="font-mono tabular-nums">{money(ledger.currency, ledger.balance)}</span>
        </div>
      ) : null}
      {ledger.tradeCount > 0 ? (
        <div className="mt-2 flex items-center justify-between text-[10px] text-white/35">
          <span>
            {ledger.tradeCount} closed · {ledger.wins}W / {ledger.losses}L
            {ledger.fees !== 0 ? ` · fees ${formatSignedMoney(ledger.fees)}` : ""}
          </span>
          <span
            className={`font-mono tabular-nums ${ledger.netPnl >= 0 ? "text-cyan-300" : "text-rose-300"}`}
          >
            {formatSignedMoney(ledger.netPnl)}
            {ledger.currency ? ` ${ledger.currency}` : ""}
          </span>
        </div>
      ) : null}
    </div>
  );
}
