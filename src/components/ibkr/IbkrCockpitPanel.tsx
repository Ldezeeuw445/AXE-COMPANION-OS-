import { IBKR_READ_ONLY_LABEL } from "@/lib/ibkr/constants";
import type { IbkrAllocation, IbkrLiveAccountState, IbkrOpenOrder, IbkrOpenPosition } from "@/lib/ibkr/types";

function money(currency: string | null | undefined, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${currency || "USD"} ${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export type IbkrCockpitView = {
  label: string;
  lastSnapshotAt: string | null;
  lastSnapshotError: string | null;
  fixture?: boolean;
  liveAccountState: IbkrLiveAccountState | null;
  openPositions: IbkrOpenPosition[];
  allocation: IbkrAllocation | null;
  openOrders: IbkrOpenOrder[];
};

export function ibkrViewFromMetadata(
  label: string,
  metadata: Record<string, unknown> | null | undefined,
): IbkrCockpitView | null {
  const meta = rec(metadata);
  const ibkr = rec(meta.ibkr);
  if (ibkr.connection !== "mcp" && !Array.isArray(meta.openPositions) && !meta.liveAccountState) {
    return null;
  }
  const live = rec(meta.liveAccountState) as IbkrLiveAccountState;
  return {
    label,
    lastSnapshotAt: typeof ibkr.lastSnapshotAt === "string" ? ibkr.lastSnapshotAt : null,
    lastSnapshotError: typeof ibkr.lastSnapshotError === "string" ? ibkr.lastSnapshotError : null,
    fixture: meta.fixture === true,
    liveAccountState: Object.keys(live).length > 0 ? live : null,
    openPositions: Array.isArray(meta.openPositions) ? (meta.openPositions as IbkrOpenPosition[]) : [],
    allocation: meta.ibkrAllocation && typeof meta.ibkrAllocation === "object" ? rec(meta.ibkrAllocation) : null,
    openOrders: Array.isArray(meta.ibkrOpenOrders) ? (meta.ibkrOpenOrders as IbkrOpenOrder[]) : [],
  };
}

export function IbkrCockpitPanel({ view }: { view: IbkrCockpitView }) {
  const state = view.liveAccountState;
  const currency = state?.currency ?? "USD";
  return (
    <section
      className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-4"
      data-testid="ibkr-cockpit-panel"
      aria-label={IBKR_READ_ONLY_LABEL}
    >
      <header className="flex flex-wrap items-center gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">
          {IBKR_READ_ONLY_LABEL}
        </p>
        <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/50">
          Read-only
        </span>
        {view.fixture ? (
          <span className="rounded-md border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-100">
            Fixture — not a live login
          </span>
        ) : null}
      </header>
      <p className="mt-1 text-sm font-semibold text-white">{view.label}</p>
      {view.lastSnapshotAt ? (
        <p className="mt-0.5 text-[11px] text-white/40">Snapshot {new Date(view.lastSnapshotAt).toUTCString()}</p>
      ) : null}
      {view.lastSnapshotError ? (
        <p className="mt-1 text-[11px] text-rose-300/80">{view.lastSnapshotError}</p>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            ["Net liq.", state?.netLiquidation],
            ["Cash", state?.totalCash],
            ["Equity", state?.equity],
            ["Buying power", state?.buyingPower],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2">
            <p className="text-[10px] uppercase tracking-[0.14em] text-white/35">{k}</p>
            <p className="mt-1 font-mono text-[13px] tabular-nums text-white">{money(currency, v)}</p>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">Open positions</p>
        {view.openPositions.length === 0 ? (
          <p className="mt-1 text-[12px] text-white/40">No open positions in this snapshot.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {view.openPositions.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-black/15 px-3 py-2 text-[12px]"
              >
                <span className="text-white">
                  {p.symbol}{" "}
                  <span className="text-white/40">
                    {p.side} · {p.quantity} · {p.assetClass}
                  </span>
                </span>
                <span className={`font-mono tabular-nums ${(p.unrealizedPnl ?? 0) >= 0 ? "text-cyan-300" : "text-rose-300"}`}>
                  {money(p.currency ?? currency, p.unrealizedPnl)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {view.allocation && Object.keys(view.allocation).length > 0 ? (
        <div className="mt-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">Allocation</p>
          <p className="mt-1 font-mono text-[11px] text-white/55">
            {Object.entries(view.allocation)
              .filter(([, v]) => typeof v === "number" || typeof v === "string")
              .map(([k, v]) => `${k} ${typeof v === "number" ? `${Math.round(v * 100)}%` : String(v)}`)
              .join(" · ")}
          </p>
        </div>
      ) : null}

      {view.openOrders.length > 0 ? (
        <div className="mt-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">Open orders (read-only)</p>
          <ul className="mt-2 space-y-1 text-[12px] text-white/70">
            {view.openOrders.map((o) => (
              <li key={o.id}>
                {o.symbol} {o.side} {o.orderType} {o.quantity ?? "—"} @ {o.limitPrice ?? "mkt"} · {o.status}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="mt-4 text-[10px] leading-relaxed text-white/30">
        No order buttons. AXE cannot stage or submit IBKR orders in Phase 1.
      </p>
    </section>
  );
}
