import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  IBKR_SECRET_APP,
  axeDeleteAppSecretArgs,
  axeSetAppSecretArgs,
  pickAppSecret,
} from "./secretRpc";

describe("IBKR secret RPC args", () => {
  it("uses the ibkr_mcp app so Companion boot cannot load user tokens", () => {
    assert.equal(IBKR_SECRET_APP, "ibkr_mcp");
    assert.notEqual(IBKR_SECRET_APP, "companion");
  });

  it("names the live service_role RPCs with p_ prefixes", () => {
    const set = axeSetAppSecretArgs("ibkr_mcp_tokens_u_a", "{\"access_token\":\"x\"}", "IBKR tokens");
    assert.deepEqual(Object.keys(set).sort(), ["p_app", "p_description", "p_key", "p_value"]);
    assert.equal(set.p_app, "ibkr_mcp");
    assert.equal(set.p_key, "ibkr_mcp_tokens_u_a");
    assert.match(set.p_value, /access_token/);
    const del = axeDeleteAppSecretArgs("ibkr_mcp_tokens_u_a");
    assert.deepEqual(del, { p_app: "ibkr_mcp", p_key: "ibkr_mcp_tokens_u_a" });
  });

  it("picks one key out of axe_get_app_secrets rows without exposing others", () => {
    const rows = [
      { key: "ibkr_oauth_dcr_client", value: "{\"client_id\":\"abc\"}" },
      { key: "ibkr_mcp_tokens_u_a", value: "{\"access_token\":\"tok\"}" },
    ];
    assert.equal(pickAppSecret(rows, "ibkr_mcp_tokens_u_a"), "{\"access_token\":\"tok\"}");
    assert.equal(pickAppSecret(rows, "missing"), null);
    assert.equal(pickAppSecret([], "ibkr_mcp_tokens_u_a"), null);
  });
});
