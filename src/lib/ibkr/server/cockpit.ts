import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ibkrViewFromMetadata, type IbkrCockpitView } from "@/components/ibkr/IbkrCockpitPanel";
import { IBKR_CONNECTION_METHOD } from "../constants";
import { isIbkrMcpEnabled } from "../env";

export async function loadIbkrCockpitView(): Promise<IbkrCockpitView | null> {
  if (!isIbkrMcpEnabled()) return null;
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("user_broker_accounts")
    .select("label,metadata,provider_status")
    .eq("user_id", user.id)
    .eq("connection_method", IBKR_CONNECTION_METHOD)
    .maybeSingle();
  if (!data) return null;
  const view = ibkrViewFromMetadata(String(data.label ?? "Interactive Brokers"), data.metadata as Record<string, unknown>);
  if (!view) return null;
  return view;
}
