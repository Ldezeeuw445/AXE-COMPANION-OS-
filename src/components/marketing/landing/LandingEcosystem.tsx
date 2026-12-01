import { LANDING_ECOSYSTEM } from "@/lib/marketing/landingCopy";
import { ONE_SUBSCRIPTION_NOTE } from "@/lib/billing/tiers";
import { availabilityLabel, ecosystemApp, isReachable } from "@/lib/ecosystem/apps";

/**
 * Where Companion sits: the phone app next to Trading OS on the desk, one
 * account between them. Two columns with a lit seam down the middle instead
 * of two cards — the seam is the shared account.
 */
export function LandingEcosystem() {
  const tradingOs = ecosystemApp("trading-os");
  const tradingOsBadge = tradingOs ? availabilityLabel(tradingOs.availability) : null;
  const { phone, desk } = LANDING_ECOSYSTEM;

  return (
    <section id="ecosystem" className="cl-section scroll-mt-16" aria-labelledby="ecosystem-title">
      <div className="cl-wrap">
        <div className="cl-eco-head cl-reveal">
          <h2 id="ecosystem-title" className="cl-h2">
            {LANDING_ECOSYSTEM.titleLead}
            <span className="cl-dim">{LANDING_ECOSYSTEM.titleAccent}</span>
          </h2>
          <p className="cl-lede">{LANDING_ECOSYSTEM.body}</p>
        </div>

        <div className="cl-eco cl-reveal">
          <div className="cl-eco-side">
            <div className="cl-eco-meta">
              <span className="cl-tag cl-tag-here">You are here</span>
              <span className="cl-mono">{phone.where}</span>
              <span>{phone.form}</span>
            </div>
            <h3 className="cl-eco-name">{phone.name}</h3>
            <ul className="cl-eco-points">
              {phone.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>

          <div className="cl-eco-side">
            <div className="cl-eco-meta">
              {tradingOsBadge ? <span className="cl-tag">{tradingOsBadge}</span> : null}
              <span className="cl-mono">{desk.where}</span>
              <span>{desk.form}</span>
            </div>
            <h3 className="cl-eco-name">{desk.name}</h3>
            <ul className="cl-eco-points">
              {desk.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            {tradingOs && isReachable(tradingOs.availability) ? (
              <a href={tradingOs.url} className="cl-btn cl-btn-ghost">
                Go to Trading OS
              </a>
            ) : (
              <p className="cl-eco-foot">Trading OS is between hosts right now, so there is nothing to click yet.</p>
            )}
          </div>
        </div>

        <p className="cl-eco-foot">
          AXE, your personal trading assistant, is in both apps. {ONE_SUBSCRIPTION_NOTE}
        </p>
      </div>
    </section>
  );
}
