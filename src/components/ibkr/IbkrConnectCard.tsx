"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IBKR_CONSENTS_HINT } from "@/lib/ibkr/constants";
import { disconnectIbkrAccountAction } from "@/app/actions/ibkr";
import { IbkrConnectCardView } from "./IbkrConnectCardView";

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
    <IbkrConnectCardView
      isLive={isLive}
      connectedLabel={connected?.label}
      busy={busy}
      message={message}
      onDisconnect={() => void onDisconnect()}
    />
  );
}
