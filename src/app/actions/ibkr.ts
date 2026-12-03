"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { IBKR_CONSENTS_HINT } from "@/lib/ibkr/constants";
import { isIbkrMcpEnabled } from "@/lib/ibkr/env";
import { disconnectIbkrAccount } from "@/lib/ibkr/server/account";
import { disconnectIbkrViaEdge, isIbkrEdgeFallback } from "@/lib/ibkr/server/connect";

export async function disconnectIbkrAccountAction(
  accountId: string,
): Promise<{ ok: boolean; message?: string; consentsHint?: string; revokedAtIbkr?: boolean }> {
  if (!isIbkrMcpEnabled()) return { ok: false, message: "IBKR MCP is not enabled." };
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Not signed in." };

  const viaEdge = await disconnectIbkrViaEdge(supabase, accountId);
  const result = viaEdge.ok
    ? viaEdge
    : isIbkrEdgeFallback(viaEdge)
      ? await disconnectIbkrAccount(supabase, user.id, accountId)
      : viaEdge;

  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath("/accounts");
  revalidatePath("/cockpit");
  revalidatePath("/chat");
  return {
    ok: true,
    consentsHint: result.consentsHint || IBKR_CONSENTS_HINT,
    revokedAtIbkr: result.revokedAtIbkr,
  };
}
