import { LANDING_FAQ } from "@/lib/marketing/landingCopy";

export function LandingFaq() {
  return (
    <section id="faq" className="cl-section scroll-mt-16" aria-labelledby="faq-title">
      <div className="cl-wrap cl-faq">
        <div className="cl-faq-head">
          <h2 id="faq-title" className="cl-h2">
            Questions,
            <span className="cl-dim">answered plainly.</span>
          </h2>
        </div>
        <div className="cl-faq-list">
          {LANDING_FAQ.map((item) => (
            <details key={item.q} className="cl-faq-item">
              <summary>
                <span>{item.q}</span>
                <span className="cl-faq-plus" aria-hidden="true" />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
