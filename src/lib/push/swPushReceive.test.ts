/**
 * PHASE C6, the last hop: the phone itself.
 *
 * `pushDelivery.test.ts` follows a watcher alert from `dispatchPushEvent` to the
 * bytes handed to the push service. `pushEvents.test.ts` only pattern-matches
 * `public/sw.js`. Neither runs the service worker, so a payload the server
 * builds and the worker cannot read (a renamed field, `session` dropped from
 * `data`) passed every test while the phone showed "New activity in AXE
 * Companion" and opened /chat.
 *
 * This file executes the real `public/sw.js` in a vm with a stand-in for the
 * worker globals, and wires the fake push service straight into its `push`
 * listener:
 *
 *   dispatchPushEvent -> send(payload) -> sw "push" -> showNotification
 *                     -> sw "notificationclick" -> focus / navigate / openWindow
 *
 * Whole suite: npm test
 * This file only: node --import ./scripts/bundler-resolve.mjs --test src/lib/push/swPushReceive.test.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import vm from "node:vm";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dispatchPushEvent } from "@/lib/push/dispatch";
import type { PushSender } from "@/lib/push/deliver";

const ORIGIN = "https://www.axecompanion.com";
const USER = "trader-1";
const swSource = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");

type Shown = { title: string; options: Record<string, unknown> & { data: Record<string, unknown> } };
type WindowClient = {
  url: string;
  focus: () => unknown;
  navigate?: (url: string) => unknown;
  postMessage: (message: unknown) => void;
};

/** Loads `public/sw.js` into a fresh context and exposes the device side of it. */
function bootServiceWorker(openClients: WindowClient[] = []) {
  const listeners = new Map<string, (event: unknown) => void>();
  const shown: Shown[] = [];
  const opened: string[] = [];

  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
    registration: {
      // The browser structured-clones options; this also moves them out of the vm realm.
      showNotification: async (title: string, options: Shown["options"]) => {
        shown.push({ title, options: structuredClone(options) });
      },
    },
    clients: {
      matchAll: async () => openClients,
      openWindow: async (url: string) => {
        opened.push(url);
        return null;
      },
    },
  };
  vm.runInNewContext(swSource, { self, URL });

  async function fire(type: string, event: Record<string, unknown>) {
    const handler = listeners.get(type);
    assert.ok(handler, `sw.js has no ${type} listener`);
    const pending: Promise<unknown>[] = [];
    handler({ ...event, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  }

  /** What the push service does with the encrypted body on the device. */
  const receive = (body: string | null) =>
    fire("push", { data: body === null ? null : { json: () => JSON.parse(body) } });

  /** The trader taps the banner (or one of its action buttons). */
  async function tap(notification: Shown, action = "") {
    let closed = false;
    await fire("notificationclick", {
      action,
      notification: { data: notification.options.data, close: () => (closed = true) },
    });
    return closed;
  }

  return { shown, opened, receive, tap };
}

/** One subscribed device; enough of supabase-js for the dispatch path below. */
function oneDevice(): SupabaseClient {
  const rows = [{ endpoint: "https://fcm.example/dev-a", p256dh: "key-0", auth: "auth-0" }];
  const query = {
    select: () => query,
    eq: () => query,
    then: <T>(ok?: (v: { data: unknown; error: null }) => T) =>
      Promise.resolve({ data: rows, error: null }).then(ok),
  };
  return { from: () => query } as unknown as SupabaseClient;
}

/** A push service that hands every payload straight to the device's worker. */
function pushServiceTo(device: ReturnType<typeof bootServiceWorker>): PushSender {
  return async (_subscription, payload) => {
    await device.receive(payload);
    return { statusCode: 201 };
  };
}

const now = new Date("2026-10-28T12:00:00.000Z");

describe("C6 push reaches the device (public/sw.js)", () => {
  it("shows the watcher's drawdown alert and opens its page on tap", async () => {
    const device = bootServiceWorker();

    const result = await dispatchPushEvent({
      userId: USER,
      category: "risk_alert",
      eventKey: "drawdown:acct-7:2026-10-28",
      title: "AXE · Daily loss limit is close",
      body: "You are 0.4% from the daily loss limit on acct-7. Stop or size down.",
      url: "/positions",
      now,
      bypassPrefs: true,
      bypassDedup: true,
      supabase: oneDevice(),
      send: pushServiceTo(device),
    });
    assert.equal(result.sent, 1);

    assert.equal(device.shown.length, 1);
    const [banner] = device.shown;
    assert.equal(banner.title, "AXE · Daily loss limit is close");
    assert.equal(banner.options.body, "You are 0.4% from the daily loss limit on acct-7. Stop or size down.");
    assert.equal(banner.options.tag, "risk_alert:drawdown:acct-7:2026-10-28");
    // A risk alert stays on the lock screen until the trader acts on it.
    assert.equal(banner.options.requireInteraction, true);
    assert.equal(banner.options.silent, false);
    assert.deepEqual(banner.options.vibrate, [320, 140, 320, 140, 320]);
    assert.deepEqual(
      (banner.options.actions as { action: string }[]).map((a) => a.action),
      ["open", "dismiss"],
    );
    assert.equal(banner.options.data.url, "/positions");
    assert.equal(banner.options.data.category, "risk_alert");

    // App closed: the tap launches it on the alert's page, not the /chat fallback.
    assert.equal(await device.tap(banner), true);
    assert.deepEqual(device.opened, ["/positions"]);
  });

  it("hands a price alert's chart session to the open app", async () => {
    const calls: string[] = [];
    const app: WindowClient = {
      url: `${ORIGIN}/feed`,
      focus: () => calls.push("focus"),
      navigate: (url) => calls.push(`navigate:${url}`),
      postMessage: (message) => calls.push(`message:${JSON.stringify(message)}`),
    };
    const device = bootServiceWorker([{ ...app, url: "https://other.example/" }, app]);

    await dispatchPushEvent({
      userId: USER,
      category: "price_alert",
      eventKey: "alert:xauusd:2410",
      title: "XAUUSD crossed 2410",
      body: "Your level is in.",
      symbol: "xauusd",
      timeframe: "15m",
      now,
      bypassPrefs: true,
      bypassDedup: true,
      supabase: oneDevice(),
      send: pushServiceTo(device),
    });

    const [banner] = device.shown;
    assert.equal(banner.title, "XAUUSD crossed 2410");
    assert.equal(banner.options.requireInteraction, false);
    assert.deepEqual(banner.options.vibrate, [220, 110, 220]);

    await device.tap(banner, "open");
    const session = banner.options.data.session;
    assert.deepEqual(session, { symbol: "XAUUSD", timeframe: "m15", lastTab: "chart" });
    assert.deepEqual(calls, [
      `message:${JSON.stringify({ type: "AXE_PUSH_OPEN", url: "/chart?symbol=XAUUSD&tf=m15", session })}`,
      "navigate:/chart?symbol=XAUUSD&tf=m15",
      "focus",
    ]);
    assert.deepEqual(device.opened, []);
  });

  it("closes without opening anything when the trader picks Dismiss", async () => {
    const device = bootServiceWorker();
    await dispatchPushEvent({
      userId: USER,
      category: "broker_disconnect",
      eventKey: "mt5:acct-7:offline",
      title: "MT5 feed went silent",
      now,
      bypassPrefs: true,
      bypassDedup: true,
      supabase: oneDevice(),
      send: pushServiceTo(device),
    });

    assert.equal(await device.tap(device.shown[0], "dismiss"), true);
    assert.deepEqual(device.opened, []);
  });

  it("still shows a banner for a push with no readable body", async () => {
    const device = bootServiceWorker();
    await device.receive(null);
    await device.receive("not json");

    assert.equal(device.shown.length, 2);
    for (const banner of device.shown) {
      assert.equal(banner.title, "AXE");
      assert.equal(banner.options.body, "New activity in AXE Companion");
      assert.equal(banner.options.data.url, "/chat");
    }
  });
});
