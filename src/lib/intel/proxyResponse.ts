import { staleReasonFromProxy } from "./providerStatus";

/** Cached rows keep the live source's failure, wherever the fallback was read. */
export type IntelEnvelope<T> =
  | { ok: true; data: T; staleReason?: string }
  | { ok: false; error: string };

function hasData(data: unknown): boolean {
  return data != null && (!Array.isArray(data) || data.length > 0);
}

export async function intelFallback<T>(
  reason: string,
  loadFallback: () => Promise<IntelEnvelope<T>>,
): Promise<IntelEnvelope<T>> {
  try {
    const db = await loadFallback();
    if (db.ok && hasData(db.data)) {
      return { ok: true, data: db.data, staleReason: reason };
    }
  } catch {
    // A second failure must not hide why the live source is unavailable.
  }
  return { ok: false, error: reason };
}

/**
 * Read one proxy request without letting a successful DB read hide an outage.
 * Request setup stays server-side in intelClient; this boundary can be tested
 * with local responses and a local fallback, without keys or network access.
 */
export async function readIntelProxyResponse<T>(opts: {
  request: () => Promise<Response>;
  normalize: (data: unknown) => T;
  loadFallback: () => Promise<IntelEnvelope<T>>;
  timeoutMs: number;
  /** Preserve feeds whose source of truth is the database when live replies are empty. */
  fallbackOnEmpty?: boolean;
}): Promise<IntelEnvelope<T>> {
  const fallback = (reason: string) => intelFallback(reason, opts.loadFallback);
  try {
    const res = await opts.request();
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return fallback(`intel_proxy_${res.status}:${body.slice(0, 120)}`);
    }
    const json = (await res.json()) as {
      ok?: boolean;
      data?: unknown;
      error?: string;
      message?: string;
      source?: unknown;
      unavailable?: unknown;
    };
    if (!json.ok) {
      const reasons = Array.isArray(json.unavailable)
        ? json.unavailable.filter((r): r is string => typeof r === "string" && !!r.trim()).slice(0, 3)
        : [];
      return fallback(
        `${json.message ?? json.error ?? "intel_proxy_unknown_error"}${reasons.length ? ` (${reasons.join("; ")})` : ""}`,
      );
    }

    const data = opts.normalize(json.data);
    const staleReason = staleReasonFromProxy(json);
    if (hasData(data)) {
      return staleReason ? { ok: true, data, staleReason } : { ok: true, data };
    }
    if (staleReason) return fallback(staleReason);

    // A healthy empty result is still empty. If older DB rows fill it, they
    // are cached rows, not evidence that the live source returned data.
    if (opts.fallbackOnEmpty === false) return { ok: true, data };
    const db = await fallback("live_source_returned_no_data");
    return db.ok ? db : { ok: true, data };
  } catch (e) {
    return fallback(
      e instanceof Error && e.name === "AbortError"
        ? `intel_proxy_timeout_${opts.timeoutMs}ms`
        : e instanceof Error ? e.message : String(e),
    );
  }
}
