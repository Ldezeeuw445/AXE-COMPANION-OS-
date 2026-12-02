"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shield, Unplug } from "lucide-react";
import { IBKR_CONSENTS_HINT, IBKR_READ_ONLY_LABEL } from "@/lib/ibkr/constants";
import { disconnectIbkrAccountAction } from "@/app/actions/ibkr";

type Connected = {
  id: string;
  label: string;
  providerStatus?: string | null;
};

export function IbkrConnectCard({
  enabled,
  connected,
}: {
  enabled: boolean;
  connected: Connected | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!enabled) return null;

  const isLive = (connected?.providerStatus ?? "").toLowerCase() === "connected";

  async function onDisconnect() {
    if (!connected) return;
    if (
      !confirm(
        "Disconnect IBKR? AXE will forget the vault reference. You should also revoke access in IBKR Client Portal → Manage Third-Party Consents.",
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await disconnectIbkrAccountAction(connected.id);
    setBusy(false);
    setMessage(result.ok ? result.consentsHint ?? IBKR_CONSENTS_HINT : result.message ?? "Disconnect failed.");
    router.refresh();
  }

  return (
    <div className="space-y-2" data-testid="ibkr-connect-card">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/20">Connect IBKR</p>
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5">
        <div className="flex items-start gap-3">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-white/35" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Interactive Brokers</p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/45">
              {IBKR_READ_ONLY_LABEL}. AXE redirects you to IBKR&apos;s own login — we never see your username or
              password. Phase 1 cannot place or stage orders.
            </p>
            {isLive ? (
              <p className="mt-2 text-[11px] text-emerald-200/80">Connected as {connected?.label ?? "IBKR"}.</p>
            ) : null}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {!isLive ? (
            <a
              href="/api/ibkr/connect"
              className="inline-flex items-center rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 py-2 text-[12px] font-semibold text-white hover:bg-white/[0.1]"
            >
              Connect IBKR
            </a>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onDisconnect()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[12px] font-semibold text-amber-100 hover:bg-amber-400/15 disabled:opacity-50"
            >
              <Unplug className="h-3.5 w-3.5" />
              {busy ? "Disconnecting…" : "Disconnect IBKR"}
            </button>
          )}
        </div>
        {message ? <p className="mt-2 text-[10px] leading-relaxed text-white/45">{message}</p> : null}
      </div>
    </div>
  );
}
