import { resolveDefaultApiUrl } from "./apiEndpoints";
import { partner } from "@/features/perps/config/partners";
import {
  getContractAddress,
  getAppPartnerChain,
  getQueryAppTargetChainId,
  getCollateralAddress,
} from "@/features/perps/utils/config";

export function resolveCurrentPartnerChain(search?: string) {
  return getAppPartnerChain({
    selectedChainId: getQueryAppTargetChainId(search),
  });
}

export function resolveCurrentPartnerChainIdentity(search?: string) {
  const currentPartnerChain = resolveCurrentPartnerChain(search);
  return {
    partnerChainKey: currentPartnerChain.partnerChainKey,
    partnerId: currentPartnerChain.partnerId,
    chainId: currentPartnerChain.chainId,
  };
}

export function resolveCurrentPartnerChainKey(search?: string) {
  return resolveCurrentPartnerChainIdentity(search).partnerChainKey;
}

export function getCurrentContractAddress(search?: string) {
  return getContractAddress({
    partnerContractAddress: resolveCurrentPartnerChain(search).contractAddress,
  });
}

export function getCurrentCollateralAddress(search?: string) {
  return getCollateralAddress({
    partnerCollateralAddress: resolveCurrentPartnerChain(search).collateralAddress,
  });
}

export const API_URL = resolveDefaultApiUrl(import.meta.env.DEV);

// Symbol is now a plain string type — the actual list is loaded dynamically from the backend.
export type Symbol = string;

// Binance market data always uses mainnet.
export const DEFAULT_PRICE_SOURCE = 'mainnet' as const;
export type PriceSource = typeof DEFAULT_PRICE_SOURCE;

// Binance USDⓈ-M futures WS routed endpoints (post-2026-04-23 migration).
// Each routed endpoint exposes its own nested /ws/<stream> (single) and
// /stream?streams=<list> (combined) subpaths. Stream-to-endpoint mapping:
//   /market/ws/<stream> — kline, aggTrade, markPrice, ticker, miniTicker, etc.
//   /public/ws/<stream> — bookTicker, depth<levels>@<speed>
//   /private             — user data streams (listenKey)
// Legacy `wss://fstream.binance.com/ws/<stream>` was decommissioned on
// 2026-04-23: connections still open but only deliver /public streams,
// silently dropping kline/markPrice/ticker frames.
// See https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams
export const BINANCE_CONFIG = {
  // Only v2 feeds with an explicit backend network may use testnet.
  testnet: {
    restUrl: 'https://testnet.binance.vision',
    wsUrl: 'wss://stream.testnet.binance.vision/ws',
    futuresRestUrl: 'https://testnet.binancefuture.com',
    futuresMarketWsUrl: 'wss://stream.binancefuture.com/ws',
    futuresPublicWsUrl: 'wss://stream.binancefuture.com/ws',
  },

  mainnet: {
    futuresRestUrl: 'https://fapi.binance.com',
    futuresMarketWsUrl: 'wss://fstream.binance.com/market/ws',
    futuresPublicWsUrl: 'wss://fstream.binance.com/public/ws',
  },
} as const;

// Scaling factors (matching backend)
// PRICE_SCALE is the 1e6 USDC amount scale (balances, margin, PnL, fees,
// withdrawals). Order and position prices are exact 1e18 DOMAIN_PRICE_SCALE.
export const PRICE_SCALE = 1_000_000n; // 1e6
export const DOMAIN_PRICE_SCALE = 1_000_000_000_000_000_000n; // 1e18
export const QUANTITY_SCALE = 100_000_000n; // 1e8
export const MIN_WITHDRAWAL_AMOUNT = 2n * PRICE_SCALE;
export const WITHDRAWAL_FEE_AMOUNT = 1n * PRICE_SCALE;
export const MAX_WITHDRAWAL_AMOUNT = 10_000n * PRICE_SCALE;

// Leverage limits
export const MIN_LEVERAGE = 1;

export const SL_ORDER_TYPES = new Set(["STOP", "STOP_MARKET", "STOP_LOSS_LIMIT"]);

export const DEFAULT_TRADE_SYMBOL =
  partner.marketPreferences?.defaultSymbol || "BTC";
export const ORDER_BOOK_REST_DEPTH_LIMIT = 500;

export const TP_ORDER_TYPES = new Set([
  "TAKE_PROFIT",
  "TAKE_PROFIT_MARKET",
  "TAKE_PROFIT_LIMIT",
]);

export const ACTIVE_ORDER_STATUSES = new Set([
  "NEW",
  "PENDING_ACTIVATION",
  "PARTIALLY_FILLED",
]);
