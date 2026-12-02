import type { Metadata } from "next";
import { AccountsScreen } from "@/components/accounts/AccountsScreen";
import { IbkrCockpitPanel, ibkrViewFromMetadata } from "@/components/ibkr/IbkrCockpitPanel";
import {
  IBKR_FIXTURE_ACCOUNT_LABEL,
  IBKR_FIXTURE_LIVE_STATE,
  IBKR_FIXTURE_META,
  IBKR_FIXTURE_METADATA,
} from "@/lib/ibkr/fixtures";
import { IBKR_CONNECTION_METHOD } from "@/lib/ibkr/constants";
import type { BrokerAccountRow } from "@/lib/broker/loadAccountsPageData";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "IBKR Phase 1 preview (fixture)",
  robots: { index: false, follow: false },
};

function previewAccount(): BrokerAccountRow {
  const snapshotAt = new Date().toISOString();
  const metadata = {
    ...IBKR_FIXTURE_METADATA,
    ibkr: { ...IBKR_FIXTURE_META, lastSnapshotAt: snapshotAt },
    liveAccountState: { ...IBKR_FIXTURE_LIVE_STATE, updatedAt: snapshotAt },
  };
  return {
    id: "fixture-ibkr",
    label: IBKR_FIXTURE_ACCOUNT_LABEL,
    provider: "ibkr",
    status: "active",
    mt5_login: null,
    mt5_server: "IBKR MCP",
    created_at: snapshotAt,
    connection_method: IBKR_CONNECTION_METHOD,
    external_connection_id: null,
    provider_status: "connected",
    last_sync_at: snapshotAt,
    masked_login: "IBKR · read-only",
    metadata,
  };
}

export default function IbkrPreviewPage() {
  const account = previewAccount();
  const view = ibkrViewFromMetadata(IBKR_FIXTURE_ACCOUNT_LABEL, account.metadata)!;
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-4 py-8">
      <p className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
        Fixture preview — mocked IBKR MCP data. No live IBKR login.
      </p>
      <div data-testid="ibkr-accounts-connect">
        <AccountsScreen
          initialAccounts={[]}
          initialActiveId={null}
          ledgers={{}}
          loadError={null}
          defaultMetaApiRegion="london"
          ibkrEnabled
        />
      </div>
      <div data-testid="ibkr-accounts-preview">
        <AccountsScreen
          initialAccounts={[account]}
          initialActiveId={account.id}
          ledgers={{
            [account.id]: {
              accountId: account.id,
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
              balance: 248650.42,
              equity: 248650.42,
              currency: "USD",
              hasBothViews: false,
              canReconcileToBalance: false,
              caveat: "",
            },
          }}
          loadError={null}
          defaultMetaApiRegion="london"
          ibkrEnabled
        />
      </div>
      <div data-testid="ibkr-cockpit-preview">
        <IbkrCockpitPanel view={{ ...view, fixture: true }} />
      </div>
    </div>
  );
}
