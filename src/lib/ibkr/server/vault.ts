import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  IBKR_SECRET_APP,
  axeDeleteAppSecretArgs,
  axeSetAppSecretArgs,
  pickAppSecret,
  type AxeAppSecretRow,
} from "../secretRpc";

/**
 * IBKR tokens and PKCE verifiers go through public.axe_*_app_secret RPCs
 * (service_role only). Those wrappers write Vault; PostgREST does not expose
 * the vault schema, so Accept-Profile: vault is not used.
 *
 * broker_connection_secrets is user-readable — store only the key name there.
 */

export { IBKR_SECRET_APP, axeDeleteAppSecretArgs, axeSetAppSecretArgs, pickAppSecret };

export type VaultConfig = {
  supabaseUrl: string;
  serviceRoleKey: string;
};

function opsClient(cfg: VaultConfig): SupabaseClient {
  return createClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function vaultConfigFromEnv(): VaultConfig | null {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const serviceRoleKey =
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE || "").trim();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return { supabaseUrl: supabaseUrl.replace(/\/+$/, ""), serviceRoleKey };
}

async function listAppSecrets(cfg: VaultConfig): Promise<AxeAppSecretRow[]> {
  const { data, error } = await opsClient(cfg).rpc("axe_get_app_secrets", { p_app: IBKR_SECRET_APP });
  if (error) {
    throw new Error(`axe_get_app_secrets failed: ${error.message}`);
  }
  return (data ?? []) as AxeAppSecretRow[];
}

export async function vaultReadSecret(
  cfg: VaultConfig,
  name: string,
): Promise<{ id: string; name: string; decrypted: string } | null> {
  const value = pickAppSecret(await listAppSecrets(cfg), name);
  if (!value) return null;
  return { id: name, name, decrypted: value };
}

export async function vaultCreateSecret(
  cfg: VaultConfig,
  name: string,
  secret: string,
  description: string,
): Promise<string> {
  const { error } = await opsClient(cfg).rpc("axe_set_app_secret", axeSetAppSecretArgs(name, secret, description));
  if (error) {
    throw new Error(`axe_set_app_secret failed: ${error.message}`);
  }
  return name;
}

export async function vaultUpsertSecret(
  cfg: VaultConfig,
  name: string,
  secret: string,
  description: string,
): Promise<string> {
  return vaultCreateSecret(cfg, name, secret, description);
}

export async function vaultDeleteSecret(cfg: VaultConfig, name: string): Promise<void> {
  const { error } = await opsClient(cfg).rpc("axe_delete_app_secret", axeDeleteAppSecretArgs(name));
  if (error) {
    throw new Error(`axe_delete_app_secret failed: ${error.message}`);
  }
}

export function parseJsonSecret<T>(raw: string): T {
  return JSON.parse(raw) as T;
}
