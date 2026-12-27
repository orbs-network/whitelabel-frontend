import axios from "axios";
import apiClient from "./client";
import type {
  GetUserResponse,
  MultiVenueCapabilitiesResponse,
  MultiVenueUserViewResponse,
  MarketID,
  MultiVenueRiskPreviewResponse,
  MultiVenuePortfolioResponse,
} from "../types";
import BN from "perps-bignumber";

export interface VenueMark {
  market: MarketID;
  streamNetwork?: "mainnet" | "testnet";
  markStreamNetwork?: "mainnet" | "testnet";
  tickerUpdatedAt?: number;
  markPrice: string;
  price?: string;
  oraclePrice?: string;
  fundingRate?: string;
  fundingIntervalHours?: number;
  nextFundingTime?: number;
  prevDayPrice?: string;
  priceChangePercent?: string;
  volume24h?: string;
  quoteVolume24h?: string;
  openInterest?: string;
  highPrice24h?: string;
  lowPrice24h?: string;
  updatedAt: number;
  // Per-market venue availability. Venues are observed independently, so one
  // venue's outage marks only its own markets. Absent on older backends.
  status?: "fresh" | "stale" | "unavailable";
}

export async function getMultiVenueMarketData(signal?: AbortSignal): Promise<VenueMark[]> {
  const { data } = await apiClient.get<{ schemaVersion: number; markets: VenueMark[] }>(
    "/api/v2/market-data", { signal },
  );
  if (data.schemaVersion !== 2) throw new Error("Unsupported multi-venue market data");
  return data.markets;
}

export interface VenueMarketDetails {
  schemaVersion: 2;
  market: MarketID;
  openInterest?: string;
  updatedAt: number;
  status: "fresh" | "stale" | "unavailable";
}

export async function getVenueMarketDetails(
  market: MarketID,
  signal?: AbortSignal,
): Promise<VenueMarketDetails> {
  const { data } = await apiClient.get<VenueMarketDetails>(
    "/api/v2/market-data/details", { params: market, signal },
  );
  if (data.schemaVersion !== 2) throw new Error("Unsupported multi-venue market details");
  requireSameMarket(data.market, market);
  return data;
}

function decimalToRaw(value: string | undefined, decimals: number): string {
  if (!value) return "0";
  const parsed = new BN(value);
  if (!parsed.isFinite()) throw new Error("Invalid schema-v2 decimal value");
  return parsed.multipliedBy(new BN(10).pow(decimals)).integerValue().toFixed(0);
}

export function remainingOrderQuantity(
  origQty: string,
  executedQty: string,
  orderId?: string,
): string {
  let original: BN;
  let executed: BN;
  try {
    original = new BN(origQty);
    executed = new BN(executedQty);
  } catch {
    throw new Error("Invalid schema-v2 pending order quantity");
  }
  if (!original.isFinite() || !executed.isFinite()) {
    throw new Error("Invalid schema-v2 pending order quantity");
  }
  const remaining = original.minus(executed);
  if (remaining.isNegative()) {
    // An over-filled pending order (e.g. executedQty ahead of origQty by
    // dust) is an upstream anomaly, but it must not blank the entire account
    // view. Clamp to zero so the rest of the state still renders.
    console.warn("[multivenue] pending order executedQty exceeds origQty; clamping remaining quantity to 0", {
      orderId,
      origQty,
      executedQty,
    });
    return "0";
  }
  return remaining.toFixed();
}

export async function hintFundingMarket(market: MarketID) {
  await apiClient.post("/api/v2/funding/interest", market);
}

export async function getMultiVenueCapabilities(
  signal?: AbortSignal,
): Promise<MultiVenueCapabilitiesResponse | null> {
  try {
    const response = await apiClient.get<MultiVenueCapabilitiesResponse>(
      "/api/v2/capabilities",
      { signal },
    );
    if (response.data.schemaVersion !== 2) {
      throw new Error("Unsupported multi-venue schema version");
    }
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return null;
    throw error;
  }
}

export async function getMultiVenueUser(
  user: string,
  timestamp: number,
  signature: string,
  signal?: AbortSignal,
): Promise<MultiVenueUserViewResponse> {
  const response = await apiClient.post<MultiVenueUserViewResponse>(
    "/api/v2/user",
    { user, timestamp, signature },
    { signal },
  );
  return response.data;
}

export async function getMultiVenueRiskPreview(
  user: string,
  market: MarketID,
  timestamp: number,
  signature: string,
  signal?: AbortSignal,
): Promise<MultiVenueRiskPreviewResponse> {
  const { data } = await apiClient.post<MultiVenueRiskPreviewResponse>(
    "/api/v2/user/risk-preview", { user, market, timestamp, signature }, { signal },
  );
  if (data.schemaVersion !== 2 || data.user?.toLowerCase() !== user.toLowerCase() ||
      data.symbol !== market.symbol || !data.market) {
    throw new Error("Invalid multi-venue risk preview identity");
  }
  requireSameMarket(data.market, market);
  // Missing accounting inputs must never become zero through the formula's
  // legacy defaults. V2 returns explicit integer base-unit values.
  const integer = (value: unknown) => typeof value === "string" && /^-?\d+$/.test(value);
  const bps = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10_000;
  if (![data.walletBalance, data.upnlOthers, data.maintenanceMarginOthers, data.aggregateNotional].every(integer) ||
      !bps(data.feeRateBps) || !Array.isArray(data.mmBrackets) || data.mmBrackets.length === 0 ||
      data.mmBrackets.some(bracket => !integer(bracket.maxNotional) || !integer(bracket.cum) || !bps(bracket.mmrBps)) ||
      (data.existingPosition && (!integer(data.existingPosition.quantity) || !integer(data.existingPosition.entryPrice) || !bps(data.existingPosition.lockedMMR))) ||
      !/^0x[0-9a-fA-F]{64}$/.test(data.stateRoot) || !Number.isSafeInteger(data.sequenceNumber) || data.sequenceNumber < 0 ||
      !Number.isSafeInteger(data.timestamp) || data.timestamp <= 0) {
    throw new Error("Multi-venue risk preview accounting is unavailable");
  }
  return data;
}

export async function getMultiVenuePortfolio(
  user: string,
  timestamp: number,
  signature: string,
  signal?: AbortSignal,
): Promise<MultiVenuePortfolioResponse> {
  const { data } = await apiClient.post<MultiVenuePortfolioResponse>(
    "/api/v2/user/portfolio", { user, timestamp, signature }, { signal },
  );
  if (data.schemaVersion !== 2 || data.source !== "tee_v2" || data.userAddress?.toLowerCase() !== user.toLowerCase() ||
      !/^0x[0-9a-fA-F]{64}$/.test(data.stateRoot) || !Number.isSafeInteger(data.sequenceNumber) || data.sequenceNumber < 0) {
    throw new Error("Invalid multi-venue portfolio identity");
  }
  const amounts = [data.totalValue, data.totalEquity, data.perpsEquity, data.walletBalance, data.availableBalance,
    data.marginUsed, data.maintenanceMargin, data.unrealizedPnl, data.realizedPnl, data.totalPnl,
    data.totalDeposits, data.totalWithdrawals, data.totalPositionUsdValue,
    data.volume24h, data.volume14d, data.volume30d, data.volumeAllTime];
  if (amounts.some(value => typeof value !== "string" || !/^-?\d+$/.test(value)) ||
      !Number.isSafeInteger(data.timestamp) || data.timestamp <= 0 || !Number.isSafeInteger(data.feeTier) || data.feeTier < 0 ||
      !Number.isInteger(data.totalFeeRateBps) || data.totalFeeRateBps < 0 || data.totalFeeRateBps > 10_000) {
    throw new Error("Multi-venue portfolio accounting is unavailable");
  }
  return data;
}

export function normalizeMultiVenueUserView(
  view: MultiVenueUserViewResponse,
): GetUserResponse {
  if (view.schemaVersion !== 2) throw new Error("Unsupported multi-venue user state");
  const state = view.state;
  const leveragePreferences = Object.fromEntries(
    (state.leveragePreferences ?? []).map((entry) => [
      `${entry.market.venue}:${entry.market.symbol}`,
      entry.leverage,
    ]),
  );
  return {
    user: {
      address: state.user,
      balance: decimalToRaw(view.risk.walletBalance, 6),
      nonce: view.sequenceNumber,
      feeTier: state.feeTier,
    },
    positions: (state.positions ?? []).map((position) => ({
      venue: position.market.venue,
      venueSymbol: position.market.venueSymbol,
      symbol: position.market.symbol,
      quantity: decimalToRaw(position.positionAmt, 8),
      entryPrice: decimalToRaw(position.entryPrice, 18),
      lockedMMR: position.lockedMMR,
      accumulatedFunding: decimalToRaw(position.accumulatedFunding, 6),
      openTimestamp: position.updateTime,
    })),
    pendingOrders: (state.pendingOrders ?? []).map((order) => ({
      orderId: order.orderId,
      clientOrderId: order.clientOrderId,
      venue: order.market.venue,
      venueSymbol: order.market.venueSymbol,
      user: state.user,
      symbol: order.market.symbol,
      orderType: order.type,
      side: order.side,
      quantity: decimalToRaw(
        remainingOrderQuantity(order.origQty, order.executedQty, order.orderId),
        8,
      ),
      price: decimalToRaw(order.price, 18),
      stopPrice: decimalToRaw(order.stopPrice, 18),
      reduceOnly: order.reduceOnly,
      closePosition: order.closePosition,
      parentOrderId: order.parentOrderId,
      bracketGroupId: order.bracketGroupId,
      attachedRole: order.attachedRole,
      timeInForce: order.timeInForce,
      timestamp: order.updateTime,
      status: order.status,
    })),
    pendingWithdrawals: (state.pendingWithdrawals ?? []).map((withdrawal) => ({
      ...withdrawal,
      amount: decimalToRaw(withdrawal.amount, 6),
    })),
    availableBalance: decimalToRaw(view.risk.availableBalance, 6),
    marginUsed: decimalToRaw(view.risk.totalIm, 6),
    maintenanceMargin: decimalToRaw(view.risk.maintenanceMargin, 6),
    marginBalance: decimalToRaw(view.risk.equity, 6),
    unrealizedPnl: decimalToRaw(view.risk.totalUpnl, 6),
    leveragePreferences,
  };
}

function requireSameMarket(actual: MarketID, expected: MarketID) {
  if (actual.venue !== expected.venue || actual.symbol !== expected.symbol || actual.venueSymbol !== expected.venueSymbol) {
    throw new Error('Market data belongs to a different venue or symbol');
  }
}

export async function getVenueKlines(
  market: MarketID,
  params: Omit<import('./marketData').HedgerKlinesParams, 'symbol'>,
  signal?: AbortSignal,
): Promise<import('./marketData').HedgerKline[]> {
  const {data} = await apiClient.get<{market:MarketID;klines:import('./marketData').HedgerKline[]}>(
    '/api/v2/market-data/klines', {params:{...params,...market},signal},
  );
  requireSameMarket(data.market,market);
  return data.klines;
}

export interface VenueDepthSnapshot {
  bids: [string, string][];
  asks: [string, string][];
  timestamp: number;
}

// Raw decimal levels with the venue's book time, for exact display estimates.
// Same URL as getVenueDepth, so both share the backend's one-second response cache.
export async function getVenueDepthSnapshot(market: MarketID, signal?: AbortSignal): Promise<VenueDepthSnapshot> {
  const {data} = await apiClient.get<{market:MarketID;bids:[string,string][];asks:[string,string][];timestamp:number}>(
    '/api/v2/market-data/depth',{params:market,signal},
  );
  requireSameMarket(data.market,market);
  if (!Array.isArray(data.bids) || !Array.isArray(data.asks) || !Number.isSafeInteger(data.timestamp) || data.timestamp <= 0) {
    throw new Error("Invalid venue depth");
  }
  return {bids: data.bids, asks: data.asks, timestamp: data.timestamp};
}

export async function getVenueDepth(market:MarketID,signal?:AbortSignal): Promise<import('../types').OrderBookData> {
  const {data} = await apiClient.get<{market:MarketID;bids:[string,string][];asks:[string,string][]}>(
    '/api/v2/market-data/depth',{params:market,signal},
  );
  requireSameMarket(data.market,market);
  const {buildOrderBookData,parseLevels} = await import('@/features/perps/utils/book');
  return buildOrderBookData(parseLevels(data.bids,'bid'),parseLevels(data.asks,'ask'));
}
