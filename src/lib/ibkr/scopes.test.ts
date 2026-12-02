import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IBKR_READ_SCOPE } from "./constants";
import {
  assertReadOnlyScopes,
  authorizeScopeParam,
  hasOnlyReadScope,
  isWriteScope,
  requestedIbkrScope,
} from "./scopes";

describe("IBKR Phase 1 scopes", () => {
  it("requests mcp.read only", () => {
    assert.equal(requestedIbkrScope(), "mcp.read");
    assert.equal(authorizeScopeParam(), "mcp.read");
    assert.equal(requestedIbkrScope().includes(" "), false);
  });

  it("accepts mcp.read and rejects write/order scopes", () => {
    assert.equal(hasOnlyReadScope([IBKR_READ_SCOPE]), true);
    assert.equal(assertReadOnlyScopes("mcp.read").ok, true);
    assert.equal(isWriteScope("mcp.write"), true);
    assert.equal(isWriteScope("mcp.orders.stage"), true);
    assert.equal(isWriteScope("mcp.orders.submit"), true);
    assert.equal(isWriteScope("mcp.read"), false);
  });

  it("refuses a token that also granted order scopes", () => {
    const result = assertReadOnlyScopes("mcp.read mcp.orders.submit");
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.reason, /mcp\.orders\.submit/);
  });

  it("refuses a request that omitted mcp.read", () => {
    const result = assertReadOnlyScopes("openid profile");
    assert.equal(result.ok, false);
  });
});
