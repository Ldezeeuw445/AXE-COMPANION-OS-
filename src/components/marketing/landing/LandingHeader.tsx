import Image from "next/image";
import Link from "next/link";
import { AppSwitcher } from "@/components/marketing/AppSwitcher";

const NAV = [
  { href: "#film", label: "Tour" },
  { href: "#intel", label: "Intel" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
] as const;

/**
 * Landing header. Never clips its own overflow: the AppSwitcher panel hangs
 * below it from sm up, and a clipping header would cut it off.
 */
export function LandingHeader() {
  return (
    <header className="cl-nav">
      <div className="cl-wrap cl-nav-in">
        <div className="cl-nav-brand">
          <Link href="/" aria-label="AXE Companion home" className="flex min-h-9 items-center">
            <Image
              src="/axe-companion-wordmark.png"
              alt="AXE Companion"
              width={1172}
              height={111}
              loading="eager"
              fetchPriority="high"
              unoptimized
            />
          </Link>
          <AppSwitcher current="companion" />
        </div>

        <nav className="cl-nav-links" aria-label="Landing">
          {NAV.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="cl-nav-actions">
          <Link href="/login" className="cl-nav-login">
            Log in
          </Link>
          <Link href="/signup" className="cl-btn cl-btn-primary cl-btn-sm">
            <span className="sm:hidden">Start</span>
            <span className="hidden sm:inline">Get started</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
