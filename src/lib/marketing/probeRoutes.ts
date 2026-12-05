/**
 * Gate for the screenshot and e2e probe screens under `/marketing/*`.
 *
 * Those screens (shell-probe, pwa-probe, journal-probe, broker-connect-probe,
 * learning-probe, poster, screenshots, ui-premium) render fixture data: a
 * "Probe Live" account, synthetic trades, mock app screens. They exist so
 * Playwright and `scripts/capture-marketing.mjs` have a stable surface to
 * shoot. Served publicly they break the no-mock-data rule: anyone could open
 * them on axecompanion.com and see invented numbers next to the real app.
 *
 * So they are off unless the process is explicitly started with
 * `AXE_PROBE_ROUTES=1`. NODE_ENV is not enough: the e2e suite and the capture
 * script both run against `next start` (production mode) on purpose, so the
 * screenshots carry no dev badge. Production never sets the flag, so there
 * these paths return 404.
 */
export const PROBE_ROUTES_ENV = "AXE_PROBE_ROUTES";

export function probeRoutesEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const raw = env[PROBE_ROUTES_ENV]?.trim().toLowerCase();
  return raw === "1" || raw === "true";
}
