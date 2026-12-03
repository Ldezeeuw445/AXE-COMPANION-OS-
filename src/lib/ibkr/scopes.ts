import { IBKR_READ_SCOPE, IBKR_WRITE_SCOPES } from "./constants";

const WRITE_SCOPE_SET = new Set<string>(IBKR_WRITE_SCOPES);

export function requestedIbkrScope(): string {
  return IBKR_READ_SCOPE;
}

export function splitScopes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isWriteScope(scope: string): boolean {
  const s = scope.trim().toLowerCase();
  if (WRITE_SCOPE_SET.has(s)) return true;
  if (s.startsWith("mcp.orders.")) return true;
  if (s === "mcp.write") return true;
  return false;
}

export function hasOnlyReadScope(scopes: readonly string[]): boolean {
  const cleaned = scopes.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return false;
  return cleaned.every((s) => s === IBKR_READ_SCOPE) && !cleaned.some(isWriteScope);
}

export type ScopeGuardResult =
  | { ok: true; scopes: string[] }
  | { ok: false; reason: string; scopes: string[] };

/**
 * Phase 1 must never request or accept write/order scopes.
 * Unknown extra scopes (openid, profile, …) are ignored; write scopes fail closed.
 */
export function assertReadOnlyScopes(raw: string | readonly string[] | null | undefined): ScopeGuardResult {
  const scopes = typeof raw === "string" || raw == null ? splitScopes(raw) : [...raw];
  const write = scopes.filter(isWriteScope);
  if (write.length > 0) {
    return {
      ok: false,
      reason: `Refusing IBKR scopes that can write or place orders: ${write.join(", ")}`,
      scopes,
    };
  }
  if (!scopes.includes(IBKR_READ_SCOPE)) {
    return {
      ok: false,
      reason: `IBKR Phase 1 requires ${IBKR_READ_SCOPE} and nothing that can trade.`,
      scopes,
    };
  }
  return { ok: true, scopes };
}

export function authorizeScopeParam(): string {
  return IBKR_READ_SCOPE;
}
