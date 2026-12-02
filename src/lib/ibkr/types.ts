import type { IBKR_SNAPSHOT_SOURCE } from "./constants";

export type IbkrSideLongShort = "long" | "short";
export type IbkrTradeSide = "buy" | "sell";

export type IbkrConnectionMeta = {
  connection: "mcp";
  scopes: ["mcp.read"];
  readOnly: true;
  snapshotSource: "ibkr_mcp";
  connectedAt: string;
  lastSnapshotAt: string | null;
  lastSnapshotError: string | null;
};

export type IbkrLiveAccountState = {
  netLiquidation: number | null;
  totalCash: number | null;
  buyingPower: number | null;
  equity: number | null;
  balance: number | null;
  currency: string | null;
  updatedAt: string;
  source: typeof IBKR_SNAPSHOT_SOURCE | "ibkr_mcp";
};

/** Shared with Trading OS — written to user_broker_accounts.metadata.openPositions. */
export type IbkrOpenPosition = {
  id: string;
  symbol: string;
  assetClass: string;
  side: IbkrSideLongShort;
  quantity: number;
  avgPrice: number | null;
  marketPrice: number | null;
  marketValue: number | null;
  unrealizedPnl: number | null;
  currency: string | null;
};

export type IbkrAllocation = Record<string, unknown>;

export type IbkrOpenOrder = {
  id: string;
  symbol: string;
  side: string | null;
  orderType: string | null;
  quantity: number | null;
  limitPrice: number | null;
  status: string | null;
  currency: string | null;
};

export type IbkrBrokerTradeRow = {
  user_id: string;
  account_id: string;
  external_trade_id: string;
  symbol: string;
  side: IbkrTradeSide;
  volume: number;
  open_time: string | null;
  close_time: string | null;
  open_price: number | null;
  close_price: number | null;
  pnl: number | null;
  fees: number | null;
  raw: Record<string, unknown>;
};

export type IbkrMetadataPatch = {
  ibkr?: IbkrConnectionMeta;
  liveAccountState?: IbkrLiveAccountState;
  openPositions?: IbkrOpenPosition[];
  ibkrAllocation?: IbkrAllocation;
  ibkrOpenOrders?: IbkrOpenOrder[];
};

export type IbkrOAuthTokens = {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  scope?: string;
  expires_in?: number;
  expires_at?: string;
  obtained_at: string;
};

export type IbkrRegisteredClient = {
  client_id: string;
  client_secret?: string;
  redirect_uri: string;
  token_endpoint_auth_method: string;
  registered_at: string;
};

export type IbkrPkceSession = {
  userId: string;
  codeVerifier: string;
  returnTo: string;
  createdAt: string;
  nonce: string;
};

export type IbkrSignedStatePayload = {
  v: 1;
  uid: string;
  n: string;
  iat: number;
  r: string;
};
