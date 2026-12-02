/**
 * Argument shapes for public.axe_*_app_secret (service_role only).
 * Kept free of server-only so tests can import them. The Next vault client
 * and the Edge Function both send these names.
 *
 * App id is `ibkr_mcp`, never `companion`: Companion boot loads
 * axe_get_app_secrets('companion') into process.env.
 */

export const IBKR_SECRET_APP = "ibkr_mcp";

export type AxeAppSecretRow = { key?: string; value?: string };

export function axeSetAppSecretArgs(key: string, value: string, description: string) {
  return {
    p_app: IBKR_SECRET_APP,
    p_key: key,
    p_value: value,
    p_description: description,
  };
}

export function axeDeleteAppSecretArgs(key: string) {
  return { p_app: IBKR_SECRET_APP, p_key: key };
}

export function pickAppSecret(rows: AxeAppSecretRow[] | null | undefined, name: string): string | null {
  const row = (rows ?? []).find((r) => r.key === name);
  const value = typeof row?.value === "string" ? row.value : "";
  return value ? value : null;
}
