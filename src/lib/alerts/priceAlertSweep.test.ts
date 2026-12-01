import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { evaluatePriceAlertsForUser } from "./priceAlertCronEvaluator.ts";
import { runPriceAlertSweep, sweepUsers, type EvaluateForUser } from "./priceAlertSweep.ts";
import type { PriceAlertRow } from "./tosPriceAlert.ts";

type Row = PriceAlertRow & { user_id: string };

function alert(partial: Partial<Row> = {}): Row {
  return {
    id: "a1",
    user_id: "u1",
    symbol: "XAUUSD",
    type: "price",
    condition: "above",
    threshold: 2700,
    status: "active",
    triggered_at: null,
    account_id: null,
    metadata: {},
    ...partial,
  };
}

// The 11 "active" rows on 1 Dec 2026 were all smart-alert templates like this:
// no symbol, no level. They are not price alerts the sweep can check.
const SMART_TEMPLATE = alert({
  id: "t1",
  user_id: "u9",
  symbol: null,
  condition: null,
  threshold: null,
  metadata: { evaluator: "smart", smartKind: "predictive", smartTitle: "Level break" },
});

/** Enough of supabase-js for the sweep and the real evaluator. */
function fakeSupabase(
  alerts: Row[],
  opts: { snapshots?: Array<Record<string, unknown>>; pushUsers?: string[] } = {},
) {
  return {
    from(table: string) {
      if (table === "chart_live_snapshots") {
        const q: Record<string, unknown> = {
          select: () => q,
          eq: () => q,
          order: () => q,
          limit: () => q,
          then: (resolve: (v: unknown) => void) => resolve({ data: opts.snapshots ?? [], error: null }),
        };
        return q;
      }
      if (table === "push_subscriptions") {
        let ids: string[] = [];
        const q: Record<string, unknown> = {
          select: () => q,
          in: (_col: string, v: string[]) => {
            ids = v;
            return q;
          },
          then: (resolve: (v: unknown) => void) =>
            resolve({
              data: (opts.pushUsers ?? []).filter((u) => ids.includes(u)).map((u) => ({ user_id: u })),
              error: null,
            }),
        };
        return q;
      }
      if (table !== "user_alerts") throw new Error(`unexpected table ${table}`);
      const filters: Array<(r: Row) => boolean> = [];
      let patch: Partial<Row> | null = null;
      const q: Record<string, unknown> = {
        select: () => q,
        limit: () => q,
        update: (p: Partial<Row>) => {
          patch = p;
          return q;
        },
        eq: (col: keyof Row, v: string) => {
          filters.push((r) => String(r[col] ?? "") === v);
          return q;
        },
        or: (expr: string) => {
          const cutoff = expr.split('triggered_at.lt."')[1]?.replace(/"$/, "") ?? "";
          filters.push((r) => r.triggered_at == null || r.triggered_at < cutoff);
          return q;
        },
        then: (resolve: (v: unknown) => void) => {
          const hit = alerts.filter((r) => filters.every((f) => f(r)));
          if (patch) {
            hit.forEach((r) => Object.assign(r, patch));
            resolve({ data: hit.map((r) => ({ id: r.id })), error: null });
            return;
          }
          resolve({ data: hit, error: null });
        },
      };
      return q;
    },
  } as unknown as SupabaseClient;
}

describe("sweepUsers", () => {
  it("keeps users with a checkable price alert, most alerts first, and skips smart templates", () => {
    const rows = [
      alert({ id: "1", user_id: "u1" }),
      alert({ id: "2", user_id: "u2" }),
      alert({ id: "3", user_id: "u2", symbol: "EURUSD", threshold: 1.1 }),
      SMART_TEMPLATE,
      alert({ id: "4", user_id: "u3", status: "triggered" }),
    ];
    assert.deepEqual(sweepUsers(rows), ["u2", "u1"]);
    assert.deepEqual(sweepUsers(rows, 1), ["u2"]);
  });
});

describe("runPriceAlertSweep", () => {
  it("checks every user with a price alert and tells the evaluator who has push", async () => {
    const calls: Array<{ userId: string; hasPush: boolean; accountId: string | null }> = [];
    const evaluate: EvaluateForUser = async (_sb, userId, o) => {
      calls.push({ userId, hasPush: o.hasPush, accountId: o.accountId });
      return { triggered: userId === "u1" ? 1 : 0, pushed: userId === "u1" ? 1 : 0, baselined: 0 };
    };
    const sb = fakeSupabase([alert({ user_id: "u1" }), alert({ id: "2", user_id: "u2" }), SMART_TEMPLATE], {
      pushUsers: ["u1"],
    });
    const summary = await runPriceAlertSweep(sb, evaluate);
    assert.equal(summary.alerts, 2);
    assert.equal(summary.users, 2);
    assert.equal(summary.triggered, 1);
    assert.equal(summary.pushed, 1);
    assert.deepEqual(
      calls.sort((a, b) => a.userId.localeCompare(b.userId)),
      [
        { userId: "u1", hasPush: true, accountId: null },
        { userId: "u2", hasPush: false, accountId: null },
      ],
    );
  });

  it("one failing user does not stop the others", async () => {
    const evaluate: EvaluateForUser = async (_sb, userId) => {
      if (userId === "u1") throw new Error("boom");
      return { triggered: 0, pushed: 0, baselined: 1 };
    };
    const summary = await runPriceAlertSweep(fakeSupabase([alert(), alert({ id: "2", user_id: "u2" })]), evaluate);
    assert.equal(summary.failedUsers, 1);
    assert.equal(summary.baselined, 1);
  });

  it("does nothing when only smart templates are active (the state on 1 Dec 2026)", async () => {
    let called = 0;
    const summary = await runPriceAlertSweep(fakeSupabase([SMART_TEMPLATE]), async () => {
      called += 1;
      return { triggered: 0, pushed: 0, baselined: 0 };
    });
    assert.equal(summary.users, 0);
    assert.equal(called, 0);
  });

  it("end to end with the real evaluator: first run records the price, a cross fires once, a second sweep does not fire again", async () => {
    const rows = [alert()];
    const pushes: string[] = [];
    const evalWith =
      (nowIso: string): EvaluateForUser =>
      (sb, userId, o) =>
        evaluatePriceAlertsForUser(sb, userId, {
          ...o,
          nowIso,
          firePush: async (input) => {
            pushes.push(input.body);
            return true;
          },
        });

    const before = fakeSupabase(rows, {
      snapshots: [{ display_symbol: "XAUUSD", last_price: 2690, timeframe: "quote" }],
      pushUsers: ["u1"],
    });
    const first = await runPriceAlertSweep(before, evalWith("2026-12-01T12:00:00.000Z"));
    assert.equal(first.baselined, 1);
    assert.equal(first.triggered, 0);

    const after = fakeSupabase(rows, {
      snapshots: [{ display_symbol: "XAUUSD", last_price: 2705, timeframe: "quote" }],
      pushUsers: ["u1"],
    });
    const second = await runPriceAlertSweep(after, evalWith("2026-12-01T12:01:00.000Z"));
    assert.equal(second.triggered, 1);
    assert.equal(second.pushed, 1);
    assert.equal(pushes.length, 1);

    // The watcher or the next minute sees the same price: no second firing.
    const third = await runPriceAlertSweep(after, evalWith("2026-12-01T12:02:00.000Z"));
    assert.equal(third.triggered, 0);
    assert.equal(pushes.length, 1);
  });
});
