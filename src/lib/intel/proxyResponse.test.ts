import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveFeed, type CachedFeed } from "./feedCache";
import { intelFeedHealth } from "./providerStatus";
import { intelFallback, readIntelProxyResponse, type IntelEnvelope } from "./proxyResponse";

const NOW = Date.parse("2026-12-05T12:00:00Z");
const PRIOR = { rows: ["prior"], savedAt: NOW - 60_000 };

function tile(round: IntelEnvelope<string[]>, cached?: CachedFeed<string[]>) {
  return resolveFeed({
    id: "insiderTrades",
    label: "Insider trades",
    description: "SEC / FMP",
    round: round.ok ? { ok: true, rows: round.data, staleReason: round.staleReason } : round,
    empty: [] as string[],
    hasRows: (rows) => rows.length > 0,
    cached,
    now: NOW,
    maxAgeMs: 86_400_000,
  });
}

function read(
  request: () => Promise<Response>,
  loadFallback: () => Promise<IntelEnvelope<string[]>>,
) {
  return readIntelProxyResponse({
    request,
    normalize: (data) => data as string[],
    loadFallback,
    timeoutMs: 12_000,
  });
}

const failures = [
  {
    name: "HTTP 503",
    request: async () => new Response("<html>upstream failure</html>", { status: 503 }),
    reason: "Bron tijdelijk niet bereikbaar (HTTP 503)",
  },
  {
    name: "provider failure",
    request: async () => Response.json({
      ok: false,
      error: "insider_sources_unavailable",
      unavailable: ["sec_edgar_empty", "fmp_api_key_missing"],
    }),
    reason: "insider_sources_unavailable (sec_edgar_empty; fmp_api_key_missing)",
  },
  {
    name: "timeout",
    request: async () => { throw new DOMException("Request aborted", "AbortError"); },
    reason: "Bron tijdelijk niet bereikbaar (timeout)",
  },
  {
    name: "network failure",
    request: async () => { throw new TypeError("fetch failed"); },
    reason: "fetch failed",
  },
];

describe("INTEL-FREE proxy failure through database fallback to provider tile", () => {
  for (const { name, request, reason } of failures) {
    it(`${name}: database rows retain the failure and the original cache age`, async () => {
      const result = await read(request, async () => ({ ok: true, data: ["db row"] }));
      const feed = tile(result, PRIOR);
      assert.deepEqual(feed.rows, ["db row"]);
      assert.equal(feed.status.state, "stale");
      assert.equal(feed.status.reason, reason);
      assert.doesNotMatch(feed.status.description ?? "", /<html>|upstream failure/);
      assert.equal(feed.live, false);
      assert.equal(feed.cache, PRIOR);
      assert.equal(tile(result).cache, undefined, "fallback rows must not start a fresh cache");
      const health = intelFeedHealth([{ live: feed.live, state: feed.status.state }]);
      assert.equal(health.hasLiveData, false);
      assert.equal(health.state, "stale");
      assert.match(health.message ?? "", /CACHED/);
    });

    it(`${name}: empty database results remain unavailable`, async () => {
      const result = await read(request, async () => ({ ok: true, data: [] }));
      assert.equal(result.ok, false);
      const feed = tile(result);
      assert.equal(feed.status.state, "error");
      assert.equal(feed.status.reason, reason);
      assert.deepEqual(feed.rows, []);
      assert.equal(feed.cache, undefined);

      const cached = tile(result, PRIOR);
      assert.equal(cached.status.state, "stale");
      assert.deepEqual(cached.rows, PRIOR.rows);
      assert.equal(cached.cache, PRIOR);
    });
  }

  it("keeps the source error if the database also fails or throws", async () => {
    for (const loadFallback of [
      async (): Promise<IntelEnvelope<string[]>> => ({ ok: false, error: "database unavailable" }),
      async (): Promise<IntelEnvelope<string[]>> => { throw new Error("database unavailable"); },
    ]) {
      const result = await read(failures[1].request, loadFallback);
      assert.deepEqual(result, { ok: false, error: failures[1].reason });
    }
  });

  it("does not turn a missing proxy configuration into a healthy feed", async () => {
    const result = await intelFallback("missing_supabase_env", async () => ({ ok: true, data: ["db row"] }));
    assert.equal(tile(result).status.state, "stale");
    assert.equal(tile(result).status.reason, "missing_supabase_env");
  });

  it("handles an invalid JSON response without losing the fallback rows", async () => {
    const result = await read(
      async () => new Response("not json"),
      async () => ({ ok: true, data: ["db row"] }),
    );
    assert.equal(tile(result).status.state, "stale");
    assert.ok(tile(result).status.reason);
    assert.equal(tile(result).cache, undefined);
  });
});

describe("INTEL-FREE healthy and proxy-cached replies", () => {
  it("keeps a healthy feed live when another feed fails", async () => {
    const healthy = await read(
      async () => Response.json({ ok: true, data: ["live row"], source: "fmp" }),
      async () => { assert.fail("a healthy feed must not read the fallback"); },
    );
    const failed = await read(failures[0].request, async () => ({ ok: true, data: [] }));
    assert.equal(tile(failed).status.state, "error");
    const feed = tile(healthy, PRIOR);
    assert.equal(feed.status.state, "live");
    assert.equal(feed.live, true);
    assert.deepEqual(feed.cache, { rows: ["live row"], savedAt: NOW });
    const healthyState = { live: feed.live, state: feed.status.state };
    assert.equal(intelFeedHealth([healthyState]).state, "fresh");
    const mixed = intelFeedHealth([healthyState, { live: false, state: tile(failed).status.state }]);
    assert.equal(mixed.hasLiveData, true);
    assert.equal(mixed.state, "stale", "one live source must not mark the whole snapshot healthy");
    assert.match(mixed.message ?? "", /unavailable/);
  });

  it("keeps a healthy empty response empty if the database has no rows", async () => {
    const result = await read(
      async () => Response.json({ ok: true, data: [] }),
      async () => ({ ok: true, data: [] }),
    );
    assert.deepEqual(result, { ok: true, data: [] });
    assert.equal(tile(result).status.reason, "no_data");
  });

  it("labels database rows filling a healthy empty reply as cached", async () => {
    const result = await read(
      async () => Response.json({ ok: true, data: [] }),
      async () => ({ ok: true, data: ["older db row"] }),
    );
    const feed = tile(result, PRIOR);
    assert.equal(feed.status.state, "stale");
    assert.equal(feed.status.reason, "live_source_returned_no_data");
    assert.equal(feed.cache, PRIOR);
  });

  it("does not fall back on an empty reply for database-only feeds", async () => {
    let fallbackCalls = 0;
    const result = await readIntelProxyResponse({
      request: async () => Response.json({ ok: true, data: [] }),
      normalize: (raw) => raw as string[],
      loadFallback: async () => {
        fallbackCalls += 1;
        return { ok: true, data: ["database row"] };
      },
      timeoutMs: 12_000,
      fallbackOnEmpty: false,
    });
    assert.deepEqual(result, { ok: true, data: [] });
    assert.equal(fallbackCalls, 0);
  });

  it("preserves source reasons when the proxy itself returns cached rows", async () => {
    const result = await read(
      async () => Response.json({ ok: true, data: ["proxy db row"], source: "db_stale", unavailable: ["finra_http_503"] }),
      async () => { assert.fail("proxy fallback rows need no second database read"); },
    );
    assert.equal(tile(result).status.state, "stale");
    assert.equal(tile(result).status.reason, "finra_http_503");
  });

  it("does not hide a proxy outage behind an empty db_stale response", async () => {
    const result = await read(
      async () => Response.json({ ok: true, data: [], source: "db_stale", unavailable: ["finra_http_503"] }),
      async () => ({ ok: true, data: [] }),
    );
    assert.equal(tile(result).status.state, "error");
    assert.equal(tile(result).status.reason, "finra_http_503");
  });

  it("handles the nullable market-tide result as well as arrays", async () => {
    const data = { netCallPremium: 10 };
    const result = await readIntelProxyResponse({
      request: failures[0].request,
      normalize: (raw) => raw as typeof data | null,
      loadFallback: async () => ({ ok: true, data }),
      timeoutMs: 12_000,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.deepEqual(result.data, data);
      assert.match(result.staleReason ?? "", /^intel_proxy_503:/);
    }
    assert.deepEqual(
      await intelFallback("market_tide_unavailable", async () => ({ ok: true, data: null })),
      { ok: false, error: "market_tide_unavailable" },
    );
  });
});
