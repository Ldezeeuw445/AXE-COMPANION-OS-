import { notFound } from "next/navigation";
import { connection } from "next/server";
import { probeRoutesEnabled } from "@/lib/marketing/probeRoutes";

/**
 * Everything under /marketing is a probe or screenshot screen with fixture
 * data. It 404s unless the server runs with AXE_PROBE_ROUTES=1 (e2e and
 * capture-marketing set it; production does not). See probeRoutes.ts.
 */
export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Decide per request, not at build: the same build serves e2e (flag on)
  // and would otherwise bake in whatever the build machine had set.
  await connection();
  if (!probeRoutesEnabled()) notFound();

  return (
    <div className="min-h-dvh bg-[#030406] text-tos-text antialiased">{children}</div>
  );
}
