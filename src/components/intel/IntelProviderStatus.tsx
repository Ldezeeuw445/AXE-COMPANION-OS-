import type { ProviderTile } from "@/lib/intel/providerStatus";

/** Native popovers keep source failures readable by touch and keyboard, without hydration. */
export function InlineStatus({ providers, id }: { providers: ProviderTile[]; id: string }) {
  const provider = providers.find((entry) => entry.id === id);
  if (!provider) return null;

  const amber = provider.state === "error" || provider.state === "stale";
  const dot = provider.state === "live" ? "bg-emerald-300" : amber ? "bg-amber-300/85" : "bg-white/25";
  const text = provider.state === "stale" ? "cached" : provider.state;
  const textColor = provider.state === "live" ? "text-emerald-300/80" : amber ? "text-amber-300/80" : "text-tos-dim";
  const badgeClass = `inline-flex shrink-0 items-center gap-1 text-[9px] font-semibold uppercase tracking-wider ${textColor}`;
  const badge = <><span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />{text}</>;
  const reason = provider.reason ?? provider.description;

  if (provider.state === "live" || !reason) {
    return <span className={badgeClass} title={provider.description}>{badge}</span>;
  }

  const popoverId = `intel-source-${id}`;
  const headingId = `${popoverId}-heading`;
  const reasonId = `${popoverId}-reason`;
  return (
    <>
      <button
        type="button"
        popoverTarget={popoverId}
        aria-label={`${provider.label}: ${text}. Source details`}
        className={`${badgeClass} min-h-11 min-w-11 cursor-pointer justify-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300`}
      >
        {badge}
        <span aria-hidden>ⓘ</span>
      </button>
      <div
        id={popoverId}
        popover="auto"
        role="dialog"
        aria-labelledby={headingId}
        aria-describedby={reasonId}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-white/15 bg-tos-bg p-4 text-tos-text shadow-xl backdrop:bg-black/40"
      >
        <h3 id={headingId} className="text-sm font-semibold">{provider.label}</h3>
        <p className={`mt-1 text-[10px] font-semibold uppercase tracking-wider ${textColor}`}>{text}</p>
        <p id={reasonId} className="mt-3 whitespace-normal text-sm leading-relaxed [overflow-wrap:anywhere]">{reason}</p>
        <button
          type="button"
          autoFocus
          popoverTarget={popoverId}
          popoverTargetAction="hide"
          className="mt-4 min-h-11 w-full cursor-pointer rounded-lg border border-white/15 px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          Close
        </button>
      </div>
    </>
  );
}
