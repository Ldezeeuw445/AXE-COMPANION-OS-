import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateOAuthNonce, generatePkceS256 } from "./pkce";
import { ibkrAllowedReturnHosts } from "./constants";
import {
  assertOAuthStateParam,
  buildPkceSession,
  isPkceSessionFresh,
  sanitizeReturnTo,
  signOAuthState,
  verifyOAuthState,
} from "./oauthState";

const SECRET = "test-ibkr-oauth-state-secret";

describe("IBKR OAuth state", () => {
  it("round-trips a signed state for the same user", async () => {
    const nonce = generateOAuthNonce();
    const token = await signOAuthState(
      { v: 1, uid: "user-1", n: nonce, iat: Date.now(), r: "https://www.axecompanion.com/accounts" },
      SECRET,
    );
    const parsed = await verifyOAuthState(token, SECRET);
    assert.equal(parsed.uid, "user-1");
    assert.equal(parsed.n, nonce);
  });

  it("rejects a tampered payload", async () => {
    const token = await signOAuthState(
      { v: 1, uid: "user-1", n: generateOAuthNonce(), iat: Date.now(), r: "/" },
      SECRET,
    );
    const [body, sig] = token.split(".");
    const tampered = `A${body.slice(1)}.${sig}`;
    await assert.rejects(() => verifyOAuthState(tampered, SECRET), /invalid/);
  });

  it("rejects an expired state", async () => {
    const token = await signOAuthState(
      { v: 1, uid: "user-1", n: generateOAuthNonce(), iat: Date.now() - 20 * 60 * 1000, r: "/" },
      SECRET,
    );
    await assert.rejects(() => verifyOAuthState(token, SECRET), /expired/);
  });

  it("rejects a missing or junk state param", () => {
    assert.throws(() => assertOAuthStateParam(""), /missing/);
    assert.throws(() => assertOAuthStateParam("not a state"), /invalid characters/);
  });

  it("stores PKCE verifier beside the user id and refuses a stale session", async () => {
    const pkce = await generatePkceS256();
    const session = buildPkceSession({
      userId: "user-1",
      codeVerifier: pkce.verifier,
      returnTo: "https://www.axecompanion.com/accounts",
      nonce: generateOAuthNonce(),
    });
    assert.equal(isPkceSessionFresh(session), true);
    assert.equal(isPkceSessionFresh({ ...session, createdAt: "2020-01-01T00:00:00.000Z" }), false);
  });

  it("only returns to allowlisted hosts", () => {
    const fallback = "https://www.axecompanion.com/accounts";
    const hosts = ibkrAllowedReturnHosts();
    assert.equal(
      sanitizeReturnTo("https://evil.example/steal", hosts, fallback),
      fallback,
    );
    assert.equal(
      sanitizeReturnTo("https://www.axecompanion.com/accounts?ibkr=connected", hosts, fallback),
      "https://www.axecompanion.com/accounts?ibkr=connected",
    );
    assert.equal(
      sanitizeReturnTo("https://www.tradingosapp.com/accounts?ibkr=connected", hosts, fallback),
      "https://www.tradingosapp.com/accounts?ibkr=connected",
    );
    assert.ok(hosts.includes("www.tradingosapp.com"));
    assert.ok(hosts.includes("tradingosapp.com"));
  });
});
