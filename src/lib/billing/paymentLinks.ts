/**
 * Yearly prices and the 7-day Pro trial (Luka, 26 Nov 2026: "het moet in
 * stripe komen"). Created in Stripe live on 2 Dec 2026 on the existing AXE
 * products; the monthly prices and their links are untouched.
 *
 *   yearly = 10 × monthly (two months free): Core €290, Pro €390,
 *   Founder €590, Elite €890 — prices axe_<plan>_yearly.
 *   trial  = AXE Pro monthly, 7 days, no card asked; without a card the
 *   subscription cancels itself when the trial ends.
 *
 * Every link carries metadata.axe_plan on the session and the subscription,
 * so the webhook resolves the plan without new env vars. Payment Link URLs are
 * public, so they live here; an env var of the same name still wins.
 */
import type { AxePlanId } from "@/lib/billing/tiers";

export type BillingInterval = "monthly" | "yearly";

type PaidPlan = Exclude<AxePlanId, "free">;

const YEARLY_LINKS: Record<PaidPlan, string> = {
  core: "https://buy.stripe.com/cNibJ2fmIgsqcNk4nOcV206",
  pro: "https://buy.stripe.com/8x228sdeAfom7t007ycV207",
  founder: "https://buy.stripe.com/fZu14o5M85NM00y5rScV208",
  elite: "https://buy.stripe.com/cNiaEYgqM7VUeVs2fGcV209",
};

const YEARLY_ENV: Record<PaidPlan, string | undefined> = {
  core: process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_CORE_YEARLY,
  pro: process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_PRO_YEARLY,
  founder: process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_FOUNDER_YEARLY,
  elite: process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_ELITE_YEARLY,
};

export const PRO_TRIAL_DAYS = 7;

export function yearlyPaymentLink(plan: AxePlanId): string | null {
  if (plan === "free") return null;
  return YEARLY_ENV[plan]?.trim() || YEARLY_LINKS[plan];
}

export function proTrialPaymentLink(): string {
  return process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK_PRO_TRIAL?.trim() || "https://buy.stripe.com/cNi14ob6s6RQ14C2fGcV20a";
}

/** Yearly price in euros: two months free. */
export function yearlyPriceEur(monthlyEur: number): number {
  return monthlyEur * 10;
}

export function parseBillingInterval(raw: string | string[] | null | undefined): BillingInterval {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v === "yearly" ? "yearly" : "monthly";
}

/** Attach the signed-in user so the webhook knows whose subscription it is. */
export function withClientReference(link: string, userId: string | null): string {
  if (!userId) return link;
  try {
    const url = new URL(link);
    url.searchParams.set("client_reference_id", userId);
    return url.toString();
  } catch {
    const sep = link.includes("?") ? "&" : "?";
    return `${link}${sep}client_reference_id=${encodeURIComponent(userId)}`;
  }
}

/**
 * One trial per account: only for someone who has never had a Stripe customer,
 * a paid plan, a Founder badge or an earlier Pro period.
 */
export function canStartProTrial(e: {
  plan: string;
  isPaid: boolean;
  founderBadge: boolean;
  stripeCustomerId: string | null;
  proUntil: string | null;
}): boolean {
  return e.plan === "free" && !e.isPaid && !e.founderBadge && !e.stripeCustomerId && !e.proUntil;
}
