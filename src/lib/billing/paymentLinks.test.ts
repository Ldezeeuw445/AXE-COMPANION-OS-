import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canStartProTrial,
  parseBillingInterval,
  proTrialPaymentLink,
  withClientReference,
  yearlyPaymentLink,
  yearlyPriceEur,
} from "./paymentLinks";

test("yearly is ten months: two months free", () => {
  assert.deepEqual([29, 39, 59, 89].map(yearlyPriceEur), [290, 390, 590, 890]);
});

test("every paid plan has a yearly link, free has none", () => {
  for (const plan of ["core", "pro", "founder", "elite"] as const) {
    assert.match(yearlyPaymentLink(plan) ?? "", /^https:\/\/buy\.stripe\.com\//);
  }
  assert.equal(yearlyPaymentLink("free"), null);
  assert.match(proTrialPaymentLink(), /^https:\/\/buy\.stripe\.com\//);
});

test("billing interval defaults to monthly", () => {
  assert.equal(parseBillingInterval(undefined), "monthly");
  assert.equal(parseBillingInterval("yearly"), "yearly");
  assert.equal(parseBillingInterval(["yearly"]), "yearly");
  assert.equal(parseBillingInterval("weekly"), "monthly");
});

test("the checkout link carries the user", () => {
  const u = new URL(withClientReference("https://buy.stripe.com/x", "user-1"));
  assert.equal(u.searchParams.get("client_reference_id"), "user-1");
  assert.equal(withClientReference("https://buy.stripe.com/x", null), "https://buy.stripe.com/x");
});

test("one trial per account", () => {
  const fresh = { plan: "free", isPaid: false, founderBadge: false, stripeCustomerId: null, proUntil: null };
  assert.equal(canStartProTrial(fresh), true);
  assert.equal(canStartProTrial({ ...fresh, stripeCustomerId: "cus_1" }), false);
  assert.equal(canStartProTrial({ ...fresh, proUntil: "2026-12-01" }), false);
  assert.equal(canStartProTrial({ ...fresh, founderBadge: true }), false);
  assert.equal(canStartProTrial({ ...fresh, plan: "pro", isPaid: true }), false);
});
