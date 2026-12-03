/**
 * OAuth2 PKCE S256 helpers. Uses Web Crypto so the same code can be tested
 * in Node and copied conceptually into the Edge Function.
 */

const VERIFIER_BYTES = 32;
const STATE_BYTES = 24;

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function utf8ToBytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

export function randomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function pkceChallengeS256(verifier: string): Promise<string> {
  const bytes = utf8ToBytes(verifier);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function generatePkceS256(): Promise<{ verifier: string; challenge: string; method: "S256" }> {
  const verifier = randomBase64Url(VERIFIER_BYTES);
  const challenge = await pkceChallengeS256(verifier);
  return { verifier, challenge, method: "S256" };
}

export function generateOAuthNonce(): string {
  return randomBase64Url(STATE_BYTES);
}

export function isPlausiblePkceVerifier(verifier: string | null | undefined): boolean {
  const v = (verifier ?? "").trim();
  if (v.length < 43 || v.length > 128) return false;
  return /^[A-Za-z0-9._~-]+$/.test(v);
}

export function isPlausibleOAuthNonce(nonce: string | null | undefined): boolean {
  const n = (nonce ?? "").trim();
  if (n.length < 16 || n.length > 128) return false;
  return /^[A-Za-z0-9._~-]+$/.test(n);
}
