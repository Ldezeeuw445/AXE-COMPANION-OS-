import Image from "next/image";
import { COMPANION_FEATURES, LANDING_APP_CAPTURES } from "@/lib/marketing/landingCopy";

/**
 * What the phone app does, as an index rather than a wall of identical cards:
 * the heading and one real screen hold still on the left while the twelve
 * lines scroll past on the right.
 */
export function LandingFeatureGrid() {
  const tools = LANDING_APP_CAPTURES.chartTools;

  return (
    <section id="features" className="cl-section scroll-mt-16" aria-labelledby="features-title">
      <div className="cl-wrap cl-feat">
        <div className="cl-feat-aside">
          <h2 id="features-title" className="cl-h2">
            Everything on your phone,
            <span className="cl-dim">today.</span>
          </h2>
          <p className="cl-lede">Each line is something AXE Companion does in the live app today — not a roadmap.</p>
          <figure className="cl-feat-shot">
            <div className="cl-phone">
              <span className="cl-phone-edge" aria-hidden="true" />
              <div className="cl-phone-screen">
                <Image src={tools.src} alt={tools.alt} fill loading="lazy" sizes="210px" />
              </div>
            </div>
            <figcaption>The chart tools drawer, as it looks in the app.</figcaption>
          </figure>
        </div>

        <ol className="cl-feat-list">
          {COMPANION_FEATURES.map(({ title, desc }, i) => (
            <li key={title} className="cl-feat-item cl-reveal">
              <span className="cl-feat-num cl-mono" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3>{title}</h3>
              <p>{desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
