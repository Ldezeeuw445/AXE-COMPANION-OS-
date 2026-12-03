import { IBKR_READ_ONLY_LABEL } from "@/lib/ibkr/constants";
import type { AccountLedger } from "@/lib/account/reconcileAccountLedger";
import { IbkrAccountFigures } from "./IbkrAccountFigures";

/** Presentational IBKR account row for tests / screenshot harness. Not a public route. */
export function IbkrLinkedAccountPreview({
  label,
  maskedLogin,
  ledger,
  freshnessBadge,
}: {
  label: string;
  maskedLogin: string;
  ledger: AccountLedger;
  freshnessBadge: string;
}) {
  return (
    <div className="space-y-2" data-testid="ibkr-accounts-connected">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/20">Your accounts</p>
      <div className="relative rounded-2xl border border-white/[0.12] bg-white/[0.04] px-4 py-3.5 ring-1 ring-white/[0.06]">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-white">{label}</span>
              <span className="rounded-md border border-cyan-400/20 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-300">
                Active
              </span>
              <span className="rounded-md border border-sky-400/20 bg-sky-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-200/90">
                {IBKR_READ_ONLY_LABEL}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-white/35">IBKR MCP · {maskedLogin}</p>
          </div>
        </div>
        <div className="mt-3 rounded-xl border border-white/[0.05] bg-black/20 px-3 py-2" data-testid="account-ledger">
          <div className="mb-1.5 flex items-center justify-end">
            <span className="inline-flex max-w-full items-center rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-white/45">
              {freshnessBadge}
            </span>
          </div>
          <IbkrAccountFigures ledger={ledger} />
        </div>
      </div>
    </div>
  );
}
