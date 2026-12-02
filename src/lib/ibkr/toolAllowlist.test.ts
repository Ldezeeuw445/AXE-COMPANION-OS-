import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  IBKR_READ_TOOLS,
  assertIbkrReadTool,
  filterListedToolsToReadOnly,
  toolNameLooksLikeWrite,
} from "./toolAllowlist";

describe("IBKR MCP tool allowlist", () => {
  it("allows the documented read tools", () => {
    for (const name of IBKR_READ_TOOLS) {
      const result = assertIbkrReadTool(name);
      assert.equal(result.ok, true, name);
    }
  });

  it("refuses order placement, staging, instructions and write tools", () => {
    const refused = [
      "place_order",
      "submit_order",
      "stage_order",
      "create_instruction",
      "prepare_trade_instruction",
      "modify_order",
      "cancel_order",
      "close_position",
      "execute_trade",
      "mcp_write_watchlist",
    ];
    for (const name of refused) {
      const result = assertIbkrReadTool(name);
      assert.equal(result.ok, false, name);
      assert.equal(toolNameLooksLikeWrite(name), true, name);
    }
  });

  it("does not treat get_orders / get_trades as write", () => {
    assert.equal(toolNameLooksLikeWrite("get_orders"), false);
    assert.equal(toolNameLooksLikeWrite("get_trades"), false);
    assert.equal(assertIbkrReadTool("get_orders").ok, true);
    assert.equal(assertIbkrReadTool("get_trades").ok, true);
  });

  it("filters a mixed tools/list down to the allowlist", () => {
    const filtered = filterListedToolsToReadOnly([
      { name: "get_account_summary" },
      { name: "place_order" },
      { name: "get_trades" },
      { name: "stage_instruction" },
    ]);
    assert.deepEqual(filtered, ["get_account_summary", "get_trades"]);
  });
});
