import "server-only";
import { getSupabaseKey, hasSupabaseConfig } from "@/lib/env";
import type { FearGreedReading } from "@/lib/market/marketTypes";
import { sanitizeFearGreed } from "@/lib/market/fearGreed";

/**
 * Crypto Fear & Greed via the shared intel-proxy (`cryptoMarket` action,
 * deployed from Ldezeeuw445/trading-os-app). The upstream index is
 * Alternative.me — keyless for us, the proxy owns caching and retries.
 *
 * Honesty contract: a failed fetch returns `reading: null` with the reason in
 * `error`; the UI shows "unavailable", never a zero or a stale number without
 * its age.
 */

const FNG_TIMEOUT_MS = 12_000;
/** Alternative.me updates once a day; 15 min revalidation is plenty. */
const FNG_REVALIDATE_SECONDS = 900;

export type FearGreedResult = {
  reading: FearGreedReading | null;
  /** Machine-readable reason when reading is null. */
  error: string | null;
  /** True when the proxy served its own cached copy after an upstream failure. */
  stale: boolean;
};

export async function loadFearGreed(): Promise<FearGreedResult> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = getSupabaseKey();
  if (!base || !anonKey || !hasSupabaseConfig()) {
    return { reading: null, error: "missing_supabase_env", stale: false };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FNG_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/functions/v1/intel-proxy`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${anonKey}`,
        apikey: anonKey,
      },
      body: JSON.stringify({ action: "cryptoMarket", args: {} }),
      signal: ctrl.signal,
      next: { revalidate: FNG_REVALIDATE_SECONDS, tags: ["intel:cryptoMarket"] },
    });
    if (!res.ok) {
      return { reading: null, error: `intel_proxy_${res.status}`, stale: false };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      data?: { fearGreed?: unknown };
      error?: string;
      message?: string;
      stale?: boolean;
    };
    if (!json.ok) {
      return {
        reading: null,
        error: json.message ?? json.error ?? "intel_proxy_unknown_error",
        stale: false,
      };
    }
    const reading = sanitizeFearGreed(json.data?.fearGreed);
    if (!reading) {
      // The proxy says the upstream source failed; that is a state, not a zero.
      return { reading: null, error: "fear_greed_unavailable_upstream", stale: Boolean(json.stale) };
    }
    return { reading, error: null, stale: Boolean(json.stale) };
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      return { reading: null, error: `intel_proxy_timeout_${FNG_TIMEOUT_MS}ms`, stale: false };
    }
    return { reading: null, error: e instanceof Error ? e.message : String(e), stale: false };
  } finally {
    clearTimeout(timer);
  }
}
