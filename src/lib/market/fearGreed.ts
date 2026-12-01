import type { FearGreedReading } from "@/lib/market/marketTypes";

/**
 * Pure Fear & Greed helpers — no "server-only", safe to import from tests
 * and (if ever needed) client components. The fetch lives in
 * fearGreedProvider.ts.
 */

export const FNG_BANDS = ["Extreme Fear", "Fear", "Neutral", "Greed", "Extreme Greed"] as const;

/**
 * Keep a reading only when it is whole: a finite 0–100 value, a known band
 * and an as-of. Anything else becomes null, never a shown number.
 * (Mirror of sanitizeFearGreed in trading-os-app's cryptoMarket.ts.)
 */
export function sanitizeFearGreed(raw: unknown): FearGreedReading | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<FearGreedReading>;
  const value = Number(r.value);
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  const band = FNG_BANDS.find((b) => b === r.band);
  if (!band) return null;
  const asOf = typeof r.asOf === "string" ? r.asOf : "";
  return {
    value: Math.round(value),
    band,
    asOf,
    attribution:
      typeof r.attribution === "string" && r.attribution ? r.attribution : "Source: Alternative.me",
  };
}
