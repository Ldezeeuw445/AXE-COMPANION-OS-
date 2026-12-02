import "server-only";

import { IBKR_MCP_RESOURCE } from "../constants";
import { assertIbkrReadTool, type IbkrReadTool } from "../toolAllowlist";

type JsonRpcRequest = {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: unknown;
};

function parseSseJson(text: string): unknown {
  const blocks = text.split("\n\n");
  for (const block of blocks) {
    const dataLines = block
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    if (dataLines.length === 0) continue;
    try {
      return JSON.parse(dataLines.join("\n"));
    } catch {
      /* next block */
    }
  }
  return JSON.parse(text);
}

async function rpc(
  accessToken: string,
  method: string,
  params?: unknown,
  sessionId?: string | null,
): Promise<{ result: unknown; sessionId: string | null }> {
  const body: JsonRpcRequest = { jsonrpc: "2.0", id: Date.now() % 1_000_000_000, method, params };
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
    "MCP-Protocol-Version": "2025-03-26",
  };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;

  const res = await fetch(IBKR_MCP_RESOURCE, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const nextSession = res.headers.get("mcp-session-id") ?? sessionId ?? null;
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`IBKR MCP ${method} failed (${res.status}).`);
  }
  const parsed = text.trim().startsWith("{") ? JSON.parse(text) : parseSseJson(text);
  const obj = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  if (obj.error) {
    const err = obj.error as { message?: string };
    throw new Error(err.message || `IBKR MCP ${method} returned an error.`);
  }
  return { result: obj.result ?? parsed, sessionId: nextSession };
}

export type IbkrMcpSession = {
  accessToken: string;
  sessionId: string | null;
};

export async function openIbkrMcpSession(accessToken: string): Promise<IbkrMcpSession> {
  const init = await rpc(accessToken, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "axe-companion", version: "0.1.0" },
  });
  try {
    await rpc(accessToken, "notifications/initialized", {}, init.sessionId);
  } catch {
    /* some servers do not require the notification */
  }
  return { accessToken, sessionId: init.sessionId };
}

export async function callIbkrReadTool(
  session: IbkrMcpSession,
  name: string,
  args: Record<string, unknown> = {},
): Promise<unknown> {
  const allowed = assertIbkrReadTool(name);
  if (!allowed.ok) throw new Error(allowed.reason);
  const { result, sessionId } = await rpc(
    session.accessToken,
    "tools/call",
    { name: allowed.name, arguments: args },
    session.sessionId,
  );
  session.sessionId = sessionId;
  return result;
}

export async function listIbkrReadTools(session: IbkrMcpSession): Promise<IbkrReadTool[]> {
  const { result, sessionId } = await rpc(session.accessToken, "tools/list", {}, session.sessionId);
  session.sessionId = sessionId;
  const rec = result && typeof result === "object" ? (result as Record<string, unknown>) : {};
  const tools = Array.isArray(rec.tools) ? rec.tools : [];
  const names: IbkrReadTool[] = [];
  for (const tool of tools) {
    const name = tool && typeof tool === "object" ? String((tool as { name?: string }).name ?? "") : "";
    const check = assertIbkrReadTool(name);
    if (check.ok) names.push(check.name);
  }
  return names;
}
