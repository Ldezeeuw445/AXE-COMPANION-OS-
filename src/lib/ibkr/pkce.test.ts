import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateOAuthNonce,
  generatePkceS256,
  isPlausibleOAuthNonce,
  isPlausiblePkceVerifier,
  pkceChallengeS256,
} from "./pkce";

describe("IBKR PKCE S256", () => {
  it("generates a verifier and S256 challenge", async () => {
    const pkce = await generatePkceS256();
    assert.equal(pkce.method, "S256");
    assert.equal(isPlausiblePkceVerifier(pkce.verifier), true);
    assert.equal(pkce.challenge, await pkceChallengeS256(pkce.verifier));
    assert.notEqual(pkce.challenge, pkce.verifier);
  });

  it("is stable for a known verifier", async () => {
    // RFC 7636 appendix B style: SHA-256 then base64url.
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const challenge = await pkceChallengeS256(verifier);
    assert.equal(challenge, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("rejects short or spaced verifiers", () => {
    assert.equal(isPlausiblePkceVerifier("short"), false);
    assert.equal(isPlausiblePkceVerifier("has spaces in the verifier value which is illegal"), false);
  });

  it("generates a nonce suitable as OAuth state", () => {
    const n = generateOAuthNonce();
    assert.equal(isPlausibleOAuthNonce(n), true);
  });
});
