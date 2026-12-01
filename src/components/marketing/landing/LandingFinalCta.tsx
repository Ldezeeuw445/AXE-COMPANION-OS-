import Link from "next/link";
import { LandingWaitlist } from "@/components/marketing/LandingWaitlist";
import { LANDING_FINAL_CTA } from "@/lib/marketing/landingCopy";

/** The last word, under the same light as the hero, and the Trading OS beta waitlist. */
export function LandingFinalCta() {
  return (
    <section className="cl-final" aria-labelledby="final-title">
      <div className="cl-final-light" aria-hidden="true" />
      <div className="cl-final-horizon" aria-hidden="true" />
      <div className="cl-wrap cl-final-inner">
        <h2 id="final-title" className="cl-reveal">
          {LANDING_FINAL_CTA.titleLead}
          <span className="cl-dim">{LANDING_FINAL_CTA.titleAccent}</span>
        </h2>
        <p className="cl-lede">{LANDING_FINAL_CTA.body}</p>
        <div className="cl-final-ctas">
          <Link href="/signup" className="cl-btn cl-btn-primary">
            Create your account
          </Link>
          <Link href="/login" className="cl-btn cl-btn-ghost">
            Log in
          </Link>
        </div>

        <div className="cl-final-waitlist">
          <p className="cl-final-waitlist-title">Trading OS beta, on the desk</p>
          <LandingWaitlist />
        </div>
      </div>
    </section>
  );
}
