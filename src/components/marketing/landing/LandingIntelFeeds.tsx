import {
  LANDING_FEEDS_BAND,
  LANDING_INTEL_FEED_COUNT,
  LANDING_INTEL_FEEDS,
} from "@/lib/marketing/landingCopy";

/**
 * The intel feeds as a ledger: one row per feed, what it is, and the public
 * source it is filled from, right-aligned so the sources read as a column.
 * The headline prints the counted constant, never a retyped number.
 */
export function LandingIntelFeeds() {
  return (
    <section id="intel" className="cl-section scroll-mt-16" aria-labelledby="intel-title">
      <div className="cl-wrap">
        <div className="cl-intel-head cl-reveal">
          <h2 id="intel-title" className="cl-h2">
            {LANDING_INTEL_FEED_COUNT} {LANDING_FEEDS_BAND.titleLead}
            <span className="cl-dim">{LANDING_FEEDS_BAND.titleAccent}</span>
          </h2>
          <p className="cl-lede">{LANDING_FEEDS_BAND.body}</p>
        </div>

        <ol className="cl-ledger">
          {LANDING_INTEL_FEEDS.map((feed, i) => (
            <li key={feed.title} className={`cl-ledger-row ${feed.span === 2 ? "cl-ledger-row--wide" : ""}`}>
              <span className="cl-ledger-num cl-mono" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="cl-ledger-title">{feed.title}</h3>
              <p className="cl-ledger-desc">{feed.desc}</p>
              <p className="cl-ledger-src cl-mono">
                <span className="sr-only">Source: </span>
                {feed.source}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
