/**
 * Hard allowlist of IBKR MCP tools Phase 1 may call.
 *
 * Official tool names were not published without a token. These names match
 * IBKR's documented Standard AI Integration read surface. Any name that looks
 * like order placement, staging, instructions, or write is refused even if
 * IBKR later exposes it under mcp.read.
 */

export const IBKR_READ_TOOLS = [
  "get_account_summary",
  "get_account_positions",
  "get_account_balances",
  "get_portfolio_allocation",
  "get_orders",
  "get_trades",
  "get_price_snapshot",
] as const;

export type IbkrReadTool = (typeof IBKR_READ_TOOLS)[number];

const READ_TOOL_SET = new Set<string>(IBKR_READ_TOOLS);

const WRITE_NAME_RE =
  /(place|submit|stage|create|send|modify|cancel|replace|close|flatten|instruction|instruct|order_|_order|write|execute|trade_|submit_order|stage_order)/i;

export function isIbkrReadTool(name: string | null | undefined): name is IbkrReadTool {
  const n = (name ?? "").trim();
  return READ_TOOL_SET.has(n);
}

export function toolNameLooksLikeWrite(name: string | null | undefined): boolean {
  const n = (name ?? "").trim();
  if (!n) return false;
  if (n === "get_orders" || n === "get_trades") return false;
  return WRITE_NAME_RE.test(n);
}

export type ToolGuardResult =
  | { ok: true; name: IbkrReadTool }
  | { ok: false; reason: string; name: string };

export function assertIbkrReadTool(name: string | null | undefined): ToolGuardResult {
  const n = (name ?? "").trim();
  if (!n) {
    return { ok: false, reason: "IBKR MCP tool name is missing.", name: "" };
  }
  if (toolNameLooksLikeWrite(n)) {
    return {
      ok: false,
      reason: `Refusing IBKR MCP tool "${n}" — name suggests order placement, staging, or write.`,
      name: n,
    };
  }
  if (!isIbkrReadTool(n)) {
    return {
      ok: false,
      reason: `Refusing IBKR MCP tool "${n}" — not on the Phase 1 read allowlist.`,
      name: n,
    };
  }
  return { ok: true, name: n };
}

export function filterListedToolsToReadOnly(
  tools: readonly { name?: string | null }[],
): IbkrReadTool[] {
  const allowed: IbkrReadTool[] = [];
  for (const tool of tools) {
    const check = assertIbkrReadTool(tool.name);
    if (check.ok) allowed.push(check.name);
  }
  return allowed;
}
