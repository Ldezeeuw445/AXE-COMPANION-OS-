import Link from "next/link";
import { AXE_BILLING_TIERS, FOUNDER_SEAT_CAP, tierById } from "@/lib/billing/tiers";
import { LANDING_CHECKOUT_HREF } from "@/lib/marketing/landingCopy";
import type { BillingCatalogState } from "@/lib/billing/types";
import { LEGAL_COPY } from "@/lib/legal/constants";

type Props = {
  catalog: BillingCatalogState | null;
};

/**
 * Pricing, generated from AXE_BILLING_TIERS: five plans side by side on one
 * rail, the recommended one under the light. Founder seats come from the
 * database on each request; Elite stays closed until Founder sells out.
 */
export function LandingPricing({ catalog }: Props) {
  const founderUsed = catalog?.founderSeatsUsed;
  const founderCap = catalog?.founderSeatsCap ?? FOUNDER_SEAT_CAP;
  const founderPrice = tierById("founder").priceEurMonthly ?? 59;
  const freeTier = tierById("free");
  const coreTier = tierById("core");
  const proTier = tierById("pro");

  return (
    <section id="pricing" className="cl-section scroll-mt-16" aria-labelledby="pricing-title">
      <div className="cl-wrap">
        <div className="cl-price-head cl-reveal">
          <h2 id="pricing-title" className="cl-h2">
            One subscription.
            <span className="cl-dim">Both apps.</span>
          </h2>
          <p className="cl-lede">
            Start free on the Trading OS desk (in beta). Core unlocks AXE Companion on your phone — upgrade further
            for unlimited AXE and more live accounts.
          </p>
        </div>

        <div className="cl-tiers grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
          {AXE_BILLING_TIERS.map((tier) => {
            const highlight = tier.badge === "Recommended";
            const locked =
              (tier.id === "elite" && !catalog?.eliteAvailable) ||
              (tier.id === "founder" && catalog && !catalog.founderAvailable);
            return (
              <article key={tier.id} className={`cl-tier ${highlight ? "cl-tier--lit" : ""}`}>
                <div className="cl-tier-top">
                  <h3>{tier.label}</h3>
                  {tier.badge ? <span className="cl-tag">{tier.badge}</span> : null}
                </div>

                <p className="cl-tier-price">
                  €{tier.priceEurMonthly ?? 0}
                  {tier.priceEurMonthly ? <small>/mo</small> : null}
                </p>
                <div>
                  <p className="cl-tier-headline">{tier.headline}</p>
                  <p className="cl-tier-chat">
                    {tier.dailyChatCap === null
                      ? `Unlimited AXE chat — fair use soft ceiling ${tier.fairUseSoftCapPerDay}/day`
                      : `${tier.dailyChatCap} AXE sends per day`}
                  </p>
                  {tier.id === "founder" && typeof founderUsed === "number" ? (
                    <p className="cl-tier-seats cl-mono">
                      {founderUsed}/{founderCap} seats claimed
                    </p>
                  ) : null}
                </div>

                {/* Only one of Founder and Elite is for sale: Elite opens when the
                    Founder seats are gone (the Trading OS landing says the same). */}
                {locked ? (
                  <span aria-disabled="true" data-landing-checkout-locked={tier.id} className="cl-btn">
                    {tier.id === "elite" ? "Opens after Founder" : "Founder is sold out"}
                  </span>
                ) : (
                  <Link
                    href={tier.priceEurMonthly ? LANDING_CHECKOUT_HREF : "/signup"}
                    data-landing-checkout={tier.id}
                    className={`cl-btn ${highlight ? "cl-btn-primary" : "cl-btn-ghost"}`}
                  >
                    {tier.priceEurMonthly ? `Choose ${tier.label}` : "Start free"}
                  </Link>
                )}

                <ul className="cl-tier-list">
                  {[...tier.includes, ...(tier.extraBenefits ?? [])].map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                  {(tier.restrictions ?? []).map((line) => (
                    <li key={line} className="cl-tier-no">
                      {line}
                    </li>
                  ))}
                </ul>

                <div className="cl-tier-notes">
                  {tier.notes?.map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </div>
              </article>
            );
          })}
        </div>

        {/* Explicit pricing facts — customer feedback 2026-10-29 (Luka signed off) */}
        <div className="cl-facts">
          <h3 className="cl-facts-title">What a plan includes, in plain facts.</h3>
          <dl>
            <div className="cl-fact">
              <dt>Broker accounts</dt>
              <dd>
                {AXE_BILLING_TIERS.map((tier, i) => (
                  <span key={tier.id}>
                    {i > 0 ? ", " : null}
                    {tier.label} <strong>{tier.liveAccountsCap}</strong>
                    {i === 0 ? " live" : null}
                  </span>
                ))}{" "}
                — plus unlimited demo/paper on every plan.
              </dd>
            </div>
            <div className="cl-fact">
              <dt>Brokers that work today</dt>
              <dd>
                MT5 via MetaApi cloud (or a hashed EA/bridge token), and Alpaca (US equities paper/live when
                configured).
              </dd>
            </div>
            <div className="cl-fact">
              <dt>Cloud connection cost</dt>
              <dd>
                The MetaApi / Alpaca link is included in your AXE subscription — no separate AXE charge for the
                connection. Your broker may still charge its own fees.
              </dd>
            </div>
            <div className="cl-fact">
              <dt>Daily AXE chat</dt>
              <dd>
                {freeTier.label} <strong>{freeTier.dailyChatCap}</strong>/day, {coreTier.label}{" "}
                <strong>{coreTier.dailyChatCap}</strong>/day (hard caps). {proTier.label} has no hard cut-off —
                fair-use soft ceiling <strong>{proTier.fairUseSoftCapPerDay}</strong>/day, Founder &amp; Elite{" "}
                <strong>{tierById("founder").fairUseSoftCapPerDay}</strong>/day — plenty for daily trading. At the
                limit we show a friendly notice, not a hard surprise block.
              </dd>
            </div>
            <div className="cl-fact">
              <dt>Founder</dt>
              <dd>
                €{founderPrice}/mo, limited to {FOUNDER_SEAT_CAP}. Keep that Founder price forever as long as you
                stay subscribed. Cancel and you keep the Founder badge; if you return later you pay the normal rate.
                Elite never gets Founder perks.
              </dd>
            </div>
            <div className="cl-fact">
              <dt>Elite Roadmap items</dt>
              <dd>
                Advanced models, premium voice and higher AI limits are labelled Roadmap on the plan — they are not
                current benefits.
              </dd>
            </div>
          </dl>
        </div>

        <p className="cl-price-foot" data-testid="founder-seats">
          {typeof founderUsed === "number" ? (
            <>
              Founder: {founderUsed}/{founderCap} spots claimed. Elite unlocks when Founder sells out. Founder
              members keep their badge; the Founder price holds while they stay subscribed.
            </>
          ) : (
            <>
              Founder is capped at {FOUNDER_SEAT_CAP} seats. When they are gone Founder closes permanently and Elite
              takes its place for new upgrades — Founder members keep their badge; the Founder price holds while
              they stay subscribed.
            </>
          )}{" "}
          You pick a plan inside the app after signing in; checkout runs on Stripe.
        </p>

        <p className="cl-legal">
          {LEGAL_COPY.tradingShort} {LEGAL_COPY.pricing}
        </p>
      </div>
    </section>
  );
}
