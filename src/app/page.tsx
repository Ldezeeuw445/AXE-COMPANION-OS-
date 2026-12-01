import type { Metadata } from "next";
import "./companion-landing.css";
import { ComplianceSiteFooter } from "@/components/legal/ComplianceSiteFooter";
import { LandingEcosystem } from "@/components/marketing/landing/LandingEcosystem";
import { LandingFaq } from "@/components/marketing/landing/LandingFaq";
import { LandingFeatureGrid } from "@/components/marketing/landing/LandingFeatureGrid";
import { LandingFilm } from "@/components/marketing/landing/LandingFilm";
import { LandingFinalCta } from "@/components/marketing/landing/LandingFinalCta";
import { LandingHeader } from "@/components/marketing/landing/LandingHeader";
import { LandingHero } from "@/components/marketing/landing/LandingHero";
import { LandingIntelFeeds } from "@/components/marketing/landing/LandingIntelFeeds";
import { LandingPricing } from "@/components/marketing/landing/LandingPricing";
import { loadLandingCatalog } from "@/lib/marketing/loadLandingCatalog";

export const metadata: Metadata = {
  title: "AXE Companion — your trading desk, in your pocket",
  description:
    "AXE Companion is the phone app of the AXE ecosystem: chart, positions, journal, alerts, news, intel and AXE, your personal AI assistant. Same login, broker accounts and data as Trading OS on your desktop.",
};

/** Founder seats are read from the database on each request — do not bake 0. */
export const dynamic = "force-dynamic";

/**
 * The AXE Companion landing. Every claim on it is checked against the live
 * product (scripts/verify-landing-claims.mjs). No mock screens, no sample
 * numbers, no empty slots: the only screens are real, dated captures of the
 * app, and a section that cannot be shown truthfully is left out rather than
 * filled.
 */
export default async function HomeLandingPage() {
  const catalog = await loadLandingCatalog();

  return (
    <div className="cl">
      <LandingHeader />
      <main>
        <LandingHero />
        <LandingFilm />
        <LandingEcosystem />
        <LandingFeatureGrid />
        <LandingIntelFeeds />
        <LandingPricing catalog={catalog} />
        <LandingFaq />
        <LandingFinalCta />
      </main>

      <ComplianceSiteFooter
        className="relative z-10"
        tagline="AXE Companion · Algorithmic insights & technical analysis tool"
      />
    </div>
  );
}
