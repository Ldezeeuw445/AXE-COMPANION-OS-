import "server-only";

/**
 * Supabase Vault access for IBKR tokens.
 *
 * broker_connection_secrets is readable by the owning user, so it may only
 * store a vault reference (name/id). Token JSON lives in vault.secrets and
 * is read with the service role via the vault schema.
 */

export type VaultConfig = {
  supabaseUrl: string;
  serviceRoleKey: string;
};

function vaultHeaders(cfg: VaultConfig, extra?: Record<string, string>): HeadersInit {
  return {
    apikey: cfg.serviceRoleKey,
    Authorization: `Bearer ${cfg.serviceRoleKey}`,
    "Accept-Profile": "vault",
    "Content-Profile": "vault",
    Accept: "application/json",
    "Content-Type": "application/json",
    ...extra,
  };
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function vaultConfigFromEnv(): VaultConfig | null {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return { supabaseUrl: supabaseUrl.replace(/\/+$/, ""), serviceRoleKey };
}

export async function vaultCreateSecret(
  cfg: VaultConfig,
  name: string,
  secret: string,
  description: string,
): Promise<string> {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/create_secret`, {
    method: "POST",
    headers: vaultHeaders(cfg),
    body: JSON.stringify({
      new_secret: secret,
      new_name: name,
      new_description: description,
    }),
  });
  const body = await readJson(res);
  if (!res.ok) {
    throw new Error(`Vault create_secret failed (${res.status}): vault schema may not be exposed in API settings.`);
  }
  if (typeof body === "string" && body) return body;
  if (body && typeof body === "object" && "id" in body) return String((body as { id: string }).id);
  return name;
}

export async function vaultReadSecret(
  cfg: VaultConfig,
  name: string,
): Promise<{ id: string; name: string; decrypted: string } | null> {
  const url = `${cfg.supabaseUrl}/rest/v1/decrypted_secrets?name=eq.${encodeURIComponent(name)}&select=id,name,decrypted_secret`;
  const res = await fetch(url, { headers: vaultHeaders(cfg) });
  if (!res.ok) {
    throw new Error(`Vault read failed (${res.status}): expose the vault schema on the Supabase API or set IBKR vault env.`);
  }
  const body = (await readJson(res)) as Array<{ id: string; name: string; decrypted_secret: string }> | null;
  const row = Array.isArray(body) ? body[0] : null;
  if (!row?.decrypted_secret) return null;
  return { id: String(row.id), name: row.name, decrypted: row.decrypted_secret };
}

export async function vaultUpsertSecret(
  cfg: VaultConfig,
  name: string,
  secret: string,
  description: string,
): Promise<string> {
  const existing = await vaultReadSecret(cfg, name).catch(() => null);
  if (existing?.id) {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/update_secret`, {
      method: "POST",
      headers: vaultHeaders(cfg),
      body: JSON.stringify({ id: existing.id, new_secret: secret, new_name: name, new_description: description }),
    });
    if (!res.ok) {
      throw new Error(`Vault update_secret failed (${res.status}).`);
    }
    return existing.id;
  }
  return vaultCreateSecret(cfg, name, secret, description);
}

export async function vaultDeleteSecret(cfg: VaultConfig, name: string): Promise<void> {
  const existing = await vaultReadSecret(cfg, name).catch(() => null);
  if (!existing?.id) return;
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/secrets?id=eq.${encodeURIComponent(existing.id)}`, {
    method: "DELETE",
    headers: vaultHeaders(cfg),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Vault delete failed (${res.status}).`);
  }
}

export function parseJsonSecret<T>(raw: string): T {
  return JSON.parse(raw) as T;
}
