import type { BrokerAdapterRegistry, BrokerApiAdapter } from "../contract";
import { createAlpacaBrokerApiAdapter } from "./alpacaLive";
import {
  axeDemoBrokerApi,
  ibkrStubBrokerApi,
} from "./stubBrokers";
import { createMt5BrokerApiAdapter } from "./mt5BrokerApi";
import type { SupabaseClient } from "@supabase/supabase-js";

export class AxeBrokerAdapterRegistry implements BrokerAdapterRegistry {
  private readonly map: Map<string, BrokerApiAdapter>;

  constructor(handlers: BrokerApiAdapter[]) {
    this.map = new Map(handlers.map((h) => [h.brokerId, h]));
  }

  get(brokerId: string): BrokerApiAdapter | undefined {
    return this.map.get(brokerId);
  }

  list(): BrokerApiAdapter[] {
    return [...this.map.values()];
  }
}

export function createAxeBrokerRegistry(
  supabase: SupabaseClient,
  userId: string,
): AxeBrokerAdapterRegistry {
  return new AxeBrokerAdapterRegistry([
    createMt5BrokerApiAdapter(supabase, userId),
    axeDemoBrokerApi,
    createAlpacaBrokerApiAdapter(supabase, userId),
    // IBKR MCP OAuth is a separate read-only path. Do not register the Gateway/TWS adapter.
    ibkrStubBrokerApi,
  ]);
}
