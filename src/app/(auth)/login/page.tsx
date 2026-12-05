import Image from "next/image";
import { LoginForm } from "@/components/auth/LoginForm";
import { ComplianceRiskNotice } from "@/components/legal/ComplianceRiskNotice";

/**
 * `error` arrives from /auth/confirm when an email confirmation link fails —
 * expired, already used, or pointed at the wrong project. Without this the
 * redirect lands on a pristine login form and the user has no idea why they
 * are not signed in.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const rawError = params?.error;
  const errorMessage = Array.isArray(rawError) ? rawError[0] : rawError;
  const rawMode = params?.mode;
  const modeParam = Array.isArray(rawMode) ? rawMode[0] : rawMode;
  const initialMode = modeParam === "signup" ? "signup" : "signin";
  const rawNext = params?.next;
  const nextParam = Array.isArray(rawNext) ? rawNext[0] : rawNext;

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden overscroll-none bg-[#050608]">
      <div className="flex h-full w-full items-center justify-center px-6 py-10">

      {/* Ambient glow behind wordmark */}
      <div
        className="pointer-events-none absolute left-1/2"
        style={{
          top: "28%",
          transform: "translate(-50%, -50%)",
        }}
        aria-hidden
      >
        <div
          style={{
            width: 480,
            height: 200,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse at center, rgba(0,224,255,0.07) 0%, rgba(0,224,255,0.02) 55%, transparent 75%)",
          }}
        />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-sm">

        {/* Wordmark */}
        <div className="mb-10 flex flex-col items-center gap-4">
          <div
            style={{
              filter:
                "drop-shadow(0 0 22px rgba(0,224,255,0.25)) drop-shadow(0 0 6px rgba(0,224,255,0.12))",
            }}
          >
            <Image
              src="/axe-companion-wordmark.png"
              alt="AXE Companion OS"
              width={1172}
              height={111}
              loading="eager"
              fetchPriority="high"
              unoptimized
              className="h-auto w-[270px] object-contain"
              style={{ mixBlendMode: "screen" }}
            />
          </div>

          {/* Separator */}
          <div
            style={{
              width: 80,
              height: 1,
              background:
                "linear-gradient(90deg, transparent, rgba(0,224,255,0.30), transparent)",
            }}
          />

          <p className="text-center text-xs leading-relaxed text-tos-muted">
            Private command channel.{" "}
            <span className="text-tos-dim">Not a social feed.</span>
          </p>
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-red-400/25 bg-red-500/[0.07] px-3 py-2.5 text-center text-[12px] leading-relaxed text-red-200/90"
          >
            {errorMessage}
          </p>
        ) : null}

        {/* Auth form */}
        <LoginForm initialMode={initialMode} next={nextParam} />

        <div className="mt-6">
          <ComplianceRiskNotice compact className="text-center" />
        </div>

        {/* Status line */}
        <div className="mt-8 flex items-center justify-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-tos-warm/50" />
          <p className="text-[10px] font-medium uppercase tracking-widest text-tos-dim">
            Private workspace · Direct channel
          </p>
          <span className="h-1.5 w-1.5 rounded-full bg-tos-warm/50" />
        </div>
      </div>
      </div>
    </div>
  );
}
