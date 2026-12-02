import { test } from "node:test";
import assert from "node:assert/strict";
import {
  earningsHourLabel,
  earningsWindow,
  mapFinnhubEarnings,
  rankUpcomingEarnings,
} from "./earningsCalendar";

test("maps a Finnhub row and keeps missing numbers null", () => {
  const { rows, skipped } = mapFinnhubEarnings([
    { symbol: "nvda", date: "2026-12-03", hour: "AMC", quarter: 3, year: 2027, epsEstimate: 0.85, revenueEstimate: 3.5e10 },
  ]);
  assert.deepEqual(skipped, { noSymbol: 0, noDate: 0, duplicate: 0 });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].symbol, "NVDA");
  assert.equal(rows[0].hour, "amc");
  assert.equal(rows[0].eps_actual, null, "no actual yet stays null, never 0");
  assert.equal(rows[0].revenue_actual, null);
  assert.equal(rows[0].source, "finnhub");
});

test("skips rows without a symbol or a valid date, and duplicates", () => {
  const { rows, skipped } = mapFinnhubEarnings([
    { symbol: "", date: "2026-12-03" },
    { symbol: "AAPL", date: "soon" },
    { symbol: "AAPL", date: "2026-12-04" },
    { symbol: "aapl", date: "2026-12-04" },
  ]);
  assert.equal(rows.length, 1);
  assert.deepEqual(skipped, { noSymbol: 1, noDate: 1, duplicate: 1 });
});

test("an unknown hour is null, not a guess", () => {
  const { rows } = mapFinnhubEarnings([{ symbol: "X", date: "2026-12-03", hour: "" }]);
  assert.equal(rows[0].hour, null);
  assert.equal(earningsHourLabel(null), "Time not given");
});

test("handles a null payload", () => {
  assert.deepEqual(mapFinnhubEarnings(null).rows, []);
});

test("window runs from yesterday to N days out", () => {
  const w = earningsWindow(new Date("2026-12-02T10:00:00Z"), 14);
  assert.deepEqual(w, { from: "2026-12-01", to: "2026-12-16" });
});

test("ranks by stated revenue estimate, drops past dates, returns in date order", () => {
  const ranked = rankUpcomingEarnings(
    [
      { symbol: "OLD", report_date: "2026-12-01", revenue_estimate: 9e12 },
      { symbol: "SMALL", report_date: "2026-12-03", revenue_estimate: 1e6 },
      { symbol: "BIG", report_date: "2026-12-05", revenue_estimate: 5e10 },
      { symbol: "MID", report_date: "2026-12-04", revenue_estimate: 2e9 },
      { symbol: "NONE", report_date: "2026-12-03", revenue_estimate: null },
    ],
    "2026-12-02",
    2,
  );
  assert.deepEqual(
    ranked.map((r) => r.symbol),
    ["MID", "BIG"],
  );
});
