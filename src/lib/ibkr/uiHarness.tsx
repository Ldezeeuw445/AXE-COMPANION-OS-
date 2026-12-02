import { IbkrCockpitPanel, ibkrViewFromMetadata } from "@/components/ibkr/IbkrCockpitPanel";
import { IbkrConnectCardView } from "@/components/ibkr/IbkrConnectCardView";
import { IbkrLinkedAccountPreview } from "@/components/ibkr/IbkrLinkedAccountPreview";
import type { AccountLedger } from "@/lib/account/reconcileAccountLedger";
import { IBKR_FIXTURE_ACCOUNT_LABEL, IBKR_FIXTURE_LIVE_STATE, IBKR_FIXTURE_METADATA } from "./fixtures";

const FIXTURE_LEDGER: AccountLedger = {
  accountId: "fixture-ibkr",
  tradeCount: 0,
  wins: 0,
  losses: 0,
  scratches: 0,
  winRate: 0,
  avgWin: null,
  avgLoss: null,
  grossPnl: 0,
  fees: 0,
  netPnl: 0,
  balance: IBKR_FIXTURE_LIVE_STATE.balance,
  equity: IBKR_FIXTURE_LIVE_STATE.equity,
  currency: "USD",
  hasBothViews: false,
  canReconcileToBalance: false,
  caveat: "",
};

/** Local screenshot / test harness. Not mounted on any public route. */
export function IbkrUiHarness() {
  const view = ibkrViewFromMetadata(IBKR_FIXTURE_ACCOUNT_LABEL, IBKR_FIXTURE_METADATA)!;
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 bg-[#030406] px-4 py-8 text-white">
      <div data-testid="ibkr-accounts-connect">
        <IbkrConnectCardView isLive={false} />
      </div>
      <IbkrLinkedAccountPreview
        label={IBKR_FIXTURE_ACCOUNT_LABEL}
        maskedLogin="IBKR · read-only"
        ledger={FIXTURE_LEDGER}
        freshnessBadge="Synched 0s ago"
      />
      <div data-testid="ibkr-cockpit-preview">
        <IbkrCockpitPanel view={{ ...view, fixture: true }} />
      </div>
    </div>
  );
}
