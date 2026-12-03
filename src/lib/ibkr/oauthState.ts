import { isPlausibleOAuthNonce, isPlausiblePkceVerifier } from "./pkce";
import type { IbkrPkceSession, IbkrSignedStatePayload } from "./types";

const STATE_MAX_AGE_MS = 15 * 60 * 1000;

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function timingSafeEqual(a: string, b: string): boolean {
  const max = Math.max(a.length, b.length);
  let mismatch = a.length === b.length ? 0 : 1;
  for (let i = 0; i < max; i += 1) {
    mismatch |= (a.charCodeAt(i) ?? 0) ^ (b.charCodeAt(i) ?? 0);
  }
  return mismatch === 0;
}

async function hmacSha256(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return bytesToBase64Url(new Uint8Array(sig));
}

export function assertOAuthStateParam(state: string | null | undefined): string {
  const s = (state ?? "").trim();
  if (!s) throw new Error("OAuth state is missing.");
  if (s.length > 2048) throw new Error("OAuth state is too large.");
  if (!/^[A-Za-z0-9._~-]+$/.test(s)) throw new Error("OAuth state has invalid characters.");
  return s;
}

export async function signOAuthState(
  payload: IbkrSignedStatePayload,
  secret: string,
): Promise<string> {
  if (!secret.trim()) throw new Error("OAuth state signing secret is missing.");
  const body = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSha256(secret, body);
  return `${body}.${sig}`;
}

export async function verifyOAuthState(
  state: string | null | undefined,
  secret: string,
  now = Date.now(),
  maxAgeMs = STATE_MAX_AGE_MS,
): Promise<IbkrSignedStatePayload> {
  const raw = assertOAuthStateParam(state);
  const dot = raw.lastIndexOf(".");
  if (dot <= 0) throw new Error("OAuth state is malformed.");
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!secret.trim()) throw new Error("OAuth state signing secret is missing.");
  const expected = await hmacSha256(secret, body);
  if (!timingSafeEqual(sig, expected)) throw new Error("OAuth state signature is invalid.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(body)));
  } catch {
    throw new Error("OAuth state payload is not JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("OAuth state payload is invalid.");
  }
  const rec = parsed as Record<string, unknown>;
  if (rec.v !== 1) throw new Error("OAuth state version is unsupported.");
  if (typeof rec.uid !== "string" || !rec.uid) throw new Error("OAuth state is missing the user.");
  if (typeof rec.n !== "string" || !isPlausibleOAuthNonce(rec.n)) {
    throw new Error("OAuth state nonce is invalid.");
  }
  if (typeof rec.iat !== "number" || !Number.isFinite(rec.iat)) {
    throw new Error("OAuth state timestamp is invalid.");
  }
  if (now - rec.iat > maxAgeMs) throw new Error("OAuth state has expired.");
  if (rec.iat > now + 60_000) throw new Error("OAuth state timestamp is in the future.");
  const returnTo = typeof rec.r === "string" ? rec.r : "";
  return { v: 1, uid: rec.uid, n: rec.n, iat: rec.iat, r: returnTo };
}

export function buildPkceSession(input: {
  userId: string;
  codeVerifier: string;
  returnTo: string;
  nonce: string;
  createdAt?: string;
}): IbkrPkceSession {
  if (!input.userId.trim()) throw new Error("PKCE session is missing userId.");
  if (!isPlausiblePkceVerifier(input.codeVerifier)) {
    throw new Error("PKCE verifier is not a valid S256 secret.");
  }
  if (!isPlausibleOAuthNonce(input.nonce)) throw new Error("PKCE nonce is invalid.");
  return {
    userId: input.userId,
    codeVerifier: input.codeVerifier,
    returnTo: input.returnTo,
    nonce: input.nonce,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

export function isPkceSessionFresh(
  session: IbkrPkceSession,
  now = Date.now(),
  maxAgeMs = STATE_MAX_AGE_MS,
): boolean {
  const created = Date.parse(session.createdAt);
  if (!Number.isFinite(created)) return false;
  return now - created <= maxAgeMs && created <= now + 60_000;
}

const ALLOWED_RETURN_PROTOCOLS = new Set(["https:", "http:"]);

export function sanitizeReturnTo(
  raw: string | null | undefined,
  allowedHosts: readonly string[],
  fallback: string,
): string {
  const value = (raw ?? "").trim() || fallback;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fallback;
  }
  if (!ALLOWED_RETURN_PROTOCOLS.has(url.protocol)) return fallback;
  const host = url.hostname.toLowerCase();
  const allowed = allowedHosts.map((h) => h.toLowerCase());
  const ok =
    allowed.includes(host) ||
    (host === "localhost" && allowed.some((h) => h === "localhost" || h.startsWith("localhost:"))) ||
    allowed.includes(url.host.toLowerCase());
  if (!ok) return fallback;
  return url.toString();
}
