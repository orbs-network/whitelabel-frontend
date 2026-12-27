// API Request/Response Types

import type { Symbol } from "@/features/perps/config/constants";

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface OrderBookData {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  midPrice: number;
}

export type RawDepthLevel = [string, string];

export type BinanceDepthMessage = {
  bids?: RawDepthLevel[];
  asks?: RawDepthLevel[];
  b?: RawDepthLevel[];
  a?: RawDepthLevel[];
};

export interface LoginRequest {
  address: string;
  partnerId: string;
  chainId: string;
  partnerChainKey: string;
  sessionPublicKey: string;
  sessionExpiresAt: number;
  timestamp: number;
  signature: string;
}

export interface LoginResponse {
  success: boolean;
  sessionExpiresAt: number;
  stateRoot?: string;
  sequenceNumber?: number;
}

export type Venue = 'BINANCE' | 'HYPERLIQUID';

export interface MarketID {
  venue: Venue;
  symbol: string;
  venueSymbol: string;
}

export interface MultiVenueCapabilityMarket {
  market: MarketID;
  fundingReady: boolean;
  openEnabled: boolean;
  allocationPct: number;
}

export interface MultiVenueCapabilitiesResponse {
  schemaVersion: 2;
  markets: MultiVenueCapabilityMarket[];
}

export interface MultiVenueAccountRiskResponse {
  walletBalance: string;
  totalUpnl: string;
  equity: string;
  totalPositionIm: string;
  totalOrderIm: string;
  totalIm: string;
  availableBalance: string;
  maintenanceMargin: string;
  liquidatable: boolean;
}

export interface MultiVenueUserStateResponse {
  user: string;
  feeTier: number;
  balance: string;
  totalDeposits: string;
  totalWithdrawals: string;
  totalCommissionPaid: string;
  totalFundingPaid: string;
  realizedPnl: string;
  positions: Array<{
    market: MarketID;
    positionAmt: string;
    entryPrice: string;
    accumulatedFunding?: string;
    lockedMMR: number;
    updateTime: number;
  }>;
  pendingOrders: Array<{
    orderId: string;
    clientOrderId: string;
    market: MarketID;
    side: OrderSide;
    type: OrderType;
    origQty: string;
    executedQty: string;
    price?: string;
    stopPrice?: string;
    status: OrderStatus;
    timeInForce: TimeInForce;
    reduceOnly: boolean;
    closePosition: boolean;
    parentOrderId?: string;
    bracketGroupId?: string;
    attachedRole?: string;
    updateTime: number;
  }>;
  pendingWithdrawals?: PendingWithdrawalResponse[];
  leveragePreferences: Array<{ market: MarketID; leverage: number }>;
  sessionPublicKey?: string;
  sessionExpiresAt?: number;
}

export interface MultiVenueUserViewResponse {
  schemaVersion: 2;
  stateRoot: string;
  sequenceNumber: number;
  state: MultiVenueUserStateResponse;
  risk: MultiVenueAccountRiskResponse;
}

// Cutover-only contract. The current symbol-only endpoint must not construct
// this type until the backend and TEE schema-v2 handlers are enabled together.
export interface OrderRequestV2 {
  requestId: string;
  order: Omit<OrderRequest['order'], 'symbol'> & { market: MarketID; clientOrderId: string };
}

export interface OrderResponseV2 {
  requestId: string;
  venue: Venue;
  symbol: string;
  venueSymbol: string;
  clientOrderId: string;
  venueOrderId?: string;
  outcome?: 'FULL' | 'PARTIAL' | 'ZERO' | 'REJECTED' | 'UNKNOWN';
  cumulativeQuantity?: string;
  averagePrice?: string;
  fee?: string;
  realizedPnl?: string;
  terminal?: boolean;
  protocolOrderId?: string;
  status?: 'NEW' | 'PENDING_ACTIVATION' | 'CANCELED' | 'RECONCILING';
  stateRoot?: string;
  sequenceNumber?: number;
}

export interface CancelOrderRequestV2 {
  requestId: string;
  user: string;
  orderId: string;
  clientOrderId: string;
  market: MarketID;
  timestamp: number;
  signature: string;
}

export interface ChangeLeverageRequestV2 {
  requestId: string;
  user: string;
  market: MarketID;
  leverage: string;
  timestamp: number;
  signature: string;
}

export interface OrderRequest {
  requestId: string;
  order: {
    user: string;
    symbol: string;
    orderType: OrderType;
    side: OrderSide;
    quantity: string;
    // Legacy 1e6 integer prices. Sent only when the exact 1e18 price is
    // representable at 1e6; "0" means no price.
    price?: string;
    stopPrice?: string;
    // Exact decimal prices ("0.0000095"), sent for every positive price.
    priceDecimal?: string;
    stopPriceDecimal?: string;
    reduceOnly: boolean;
    closePosition: boolean;
    timeInForce: TimeInForce;
    timestamp: number;
    signature?: string;
    skipRiskEngine?: boolean;
    bracket?: BracketOrderRequest;
    replacement?: OrderReplacementRequest;
  };
}

export interface OrderReplacementRequest {
  orderId: string;
  timestamp: number;
  signature: string;
}

export interface BracketOrderLegRequest {
  orderType: OrderType;
  // Legacy 1e6 integers, only when representable; the decimal fields always
  // carry the exact prices.
  stopPrice?: string;
  price?: string;
  stopPriceDecimal?: string;
  priceDecimal?: string;
  timeInForce?: TimeInForce;
}

export interface BracketOrderRequest {
  takeProfit?: BracketOrderLegRequest;
  stopLoss?: BracketOrderLegRequest;
  bracketSignature: string;
}

export type OrderExecutionStatus =
  | "EXECUTING"
  | "ATTEMPT_FAILED"
  | "OUTCOME_UNKNOWN"
  | "NO_MORE_ATTEMPTS"
  | "NO_FILL_RETRY_PENDING"
  | "NO_FILL_ATTEMPTS_EXHAUSTED";

export interface OrderResponse {
  orderId: string;
  clientOrderId?: string;
  /** The request id the order was submitted under (schema v2). */
  requestId?: string;
  venue?: Venue;
  venueSymbol?: string;
  user: string;
  symbol: string;
  orderType: OrderType;
  side: OrderSide;
  quantity: string;
  price: string;
  stopPrice: string;
  priceDecimal?: string;
  stopPriceDecimal?: string;
  reduceOnly: boolean;
  closePosition: boolean;
  timeInForce: TimeInForce;
  timestamp: number;
  status: OrderStatus;
  executionStatus?: OrderExecutionStatus;
  stateRoot?: string;
  sequenceNumber?: number;
  teeSignature?: string;
  entryPrice?: string;
  fee?: string;
  parentOrderId?: string;
  bracketGroupId?: string;
  attachedRole?: string;
}

export interface PositionResponse {
  symbol: string;
  venue?: Venue;
  venueSymbol?: string;
  quantity: string;
  entryPrice: string;
  entryPriceDecimal?: string;
  markPrice?: string;
  markPriceDecimal?: string;
  liquidationPrice?: string;
  liquidationPriceDecimal?: string;
  maintenanceMargin?: string;
  initialMargin?: string;
  lockedMMR?: number;
  accumulatedFunding: string;
  openTimestamp: number;
  allocatedMargin?: string;
  leverage?: number;
}

export interface UserResponse {
  address: string;
  balance: string;
  nonce: number;
  feeTier?: number;
}

export interface PendingWithdrawalResponse {
  withdrawalId: string;
  recipient: string;
  amount: string;
  requestedAt: number;
  availableAt: number;
}

export interface GetUserResponse {
  user: UserResponse;
  positions: PositionResponse[];
  pendingOrders: OrderResponse[];
  pendingWithdrawals: PendingWithdrawalResponse[];
  availableBalance: string;
  marginUsed: string;
  maintenanceMargin?: string;
  marginBalance?: string;
  unrealizedPnl: string;
  leveragePreferences?: Record<string, number>;
  /**
   * Markets the account holds or has orders on without a usable price (a
   * stale feed, or a contract size adjustment in progress). The account-level
   * figures are then empty and positions there carry no mark price.
   */
  priceUnavailable?: PriceUnavailableResponse;
}

export interface PriceUnavailableResponse {
  symbols: string[];
  message: string;
  /** The subset of symbols held by a contract size adjustment (share split). */
  adjustingSymbols?: string[];
}

export interface UserPortfolioResponse {
  userAddress: string;
  totalValue: string;
  totalEquity: string;
  perpsEquity: string;
  walletBalance: string;
  availableBalance: string;
  marginUsed: string;
  maintenanceMargin: string;
  unrealizedPnl: string;
  realizedPnl: string;
  totalPnl: string;
  totalDeposits?: string;
  totalWithdrawals?: string;
  totalPositionUsdValue: string;
  volume24h: string;
  volume14d: string;
  volume30d: string;
  volumeAllTime: string;
  feeTier: number;
  totalFeeRateBps: number;
  timestamp: number;
  source: "sql_current" | "hedger_accounting" | "tee_v2";
}

export interface MultiVenuePortfolioResponse extends UserPortfolioResponse {
  schemaVersion: 2;
  stateRoot: string;
  sequenceNumber: number;
  source: "tee_v2";
}

export interface RiskMMBracket {
  maxNotional?: string;
  mmrBps: number;
  cum?: string;
  maxLeverage?: number;
}

export interface RiskSymbolConfig {
  defaultLeverage: number;
  maxLeverage?: number;
  mmBrackets: RiskMMBracket[];
}

export interface RiskConfigResponse {
  symbols: Record<string, RiskSymbolConfig>;
  feeTiers?: RiskFeeTier[];
}

export interface RiskFeeTier {
  tierLevel: number;
  totalFeeRateBps: number;
}

export interface RiskPreviewMMBracket {
  maxNotional: string;
  mmrBps: number;
  cum: string;
  maxLeverage?: number;
}

export interface RiskPreviewPosition {
  quantity: string;
  entryPrice: string;
  lockedMMR: number;
}

export interface RiskPreviewResponse {
  user: string;
  symbol: string;
  walletBalance: string;
  upnlOthers: string;
  maintenanceMarginOthers: string;
  feeTier: number;
  feeRateBps: number;
  aggregateNotional: string;
  mmBrackets?: RiskPreviewMMBracket[];
  existingPosition?: RiskPreviewPosition;
  timestamp: number;
}

export interface MultiVenueRiskPreviewResponse extends RiskPreviewResponse {
  schemaVersion: 2;
  stateRoot: string;
  sequenceNumber: number;
  market: MarketID;
}

export interface WithdrawRequest {
  requestId: string;
  user: string;
  amount: string;
  isMax: boolean;
  isLegacyUser?: boolean;
  timestamp: number;
  signature: string;
}

export interface WithdrawResponse {
  withdrawalId: string;
  user: string;
  amount: string;
  timestamp: number;
  status: string;
  stateRoot?: string;
  sequenceNumber?: number;
  teeSignature?: string;
}

export interface CancelOrderRequest {
  requestId: string;
  orderId?: string;
  timestamp: number;
  signature: string;
}

// Enums
export type OrderType = 'LIMIT' | 'MARKET' | 'STOP' | 'STOP_MARKET' | 'STOP_LOSS_LIMIT' | 'TAKE_PROFIT' | 'TAKE_PROFIT_MARKET' | 'TAKE_PROFIT_LIMIT';
export type OrderSide = 'BUY' | 'SELL';
export type TimeInForce = 'GTC' | 'IOC' | 'FOK';
export type OrderStatus = 'RECONCILING' | 'NEW' | 'PENDING_ACTIVATION' | 'PARTIALLY_FILLED' | 'FILLED' | 'CANCELED' | 'EXPIRED' | 'REJECTED';

// Rollup Explorer types
export interface TradeItem {
  venue?: Venue;
  venueSymbol?: string;
  id: number;
  symbol: string;
  side: string;
  quantity: string;
  price: string;
  fee: string;
  realizedPnl: string;
  isClose: boolean;
  timestamp: number;
}

export interface OrderHistoryItem {
  id: number;
  operationType: string;
  symbol: string;
  /** Exact schema-v2 market (for example a Hyperliquid funding charge). Legacy rows omit it. */
  venue?: Venue;
  venueSymbol?: string;
  side: string;
  quantity: string;
  price: string;
  amount: string;
  fee: string;
  realizedPnl: string;
  status: string;
  rejectReason: string;
  timestamp: number;
  extraData?: string;
}

export interface WithdrawalPayout {
  status: "UNAVAILABLE" | "COOLDOWN" | "CLAIMABLE" | "PAUSED" | "PAID";
  chainId?: number;
  contractAddress?: string;
  sequence?: string;
  recipient?: string;
  /** Collateral token-native units, not protocol accounting units. */
  amount?: string;
  /** Chain timestamp, in seconds. */
  unlockAt?: number;
}

export interface WithdrawalLifecycle {
  payout?: WithdrawalPayout;
  withdrawalId?: string;
  eventWithdrawalId?: string;
  status: "REQUEST_REJECTED" | "REQUEST_ACCEPTED" | "RELEASE_ACCEPTED" | "ROLLUP_CONFIRMED" | "RELEASE_FAILED" | "LINK_UNAVAILABLE" | "FEE_ONLY";
  availableAt?: number;
  release?: {
    operationId?: number;
    requestId?: string;
    status: string;
    timestamp?: number;
    teeSequence: number;
    rollupId?: number;
    rollupStatus?: string;
    txHash?: string;
    confirmedAt?: number;
  };
}

export interface TransactionItem {
  accountingStatus?: "UNAVAILABLE";
  id: number;
  operationType: string;
  amount: string;
  fee?: string;
  extraData?: string;
  symbol: string;
  status: string;
  timestamp: number;
  withdrawal?: WithdrawalLifecycle;
}

export interface RollupItem {
  id: number;
  oldStateRoot: string;
  newStateRoot: string;
  oldSequence: number;
  newSequence: number;
  txHash: string;
  blockNumber: number;
  operationsCount: number;
  status: string;
  submittedAt: number;
}

export interface OperationItem {
  id: number;
  operationType: string;
  userAddress: string;
  symbol: string;
  side: string;
  quantity: string;
  price: string;
  amount: string;
  fee: string;
  realizedPnl: string;
  status: string;
  rejectReason: string;
  timestamp: number;
  teeSequence?: number;
  stateRoot?: string;
}

export interface WSFillEvent {
  type: 'FILL';
  channel: string;
  data: {
    fillId: string;
    orderId: string;
    user: string;
    symbol: string;
    venue?: Venue;
    venueSymbol?: string;
    realizedPnl?: string;
    side: OrderSide;
    quantity: string;
    price: string;
    fee: string;
    timestamp: number;
  };
}

// Domain types for UI
export interface Position {
  symbol: string;
  venue?: Venue;
  venueSymbol?: string;
  quantity: bigint;
  entryPrice: bigint;
  liquidationPrice?: bigint;
  maintenanceMargin?: bigint;
  initialMargin?: bigint;
  lockedMMR?: number;
  accumulatedFunding: bigint;
  openTimestamp: number;
  allocatedMargin?: bigint;
  leverage?: number;
  // Computed
  unrealizedPnL?: bigint;
  currentPrice?: bigint;
}

export interface Order {
  orderId: string;
  clientOrderId?: string;
  venue?: Venue;
  venueSymbol?: string;
  symbol: string;
  orderType: OrderType;
  side: OrderSide;
  quantity: bigint;
  price: bigint;
  stopPrice: bigint;
  reduceOnly: boolean;
  closePosition: boolean;
  timeInForce: TimeInForce;
  timestamp: number;
  status: OrderStatus;
  executionStatus?: OrderExecutionStatus;
  parentOrderId?: string;
  bracketGroupId?: string;
  attachedRole?: string;
}

export interface AccountSummary {
  balance: bigint;
  availableBalance: bigint;
  marginUsed: bigint;
  maintenanceMargin?: bigint;
  marginBalance?: bigint;
  unrealizedPnL: bigint;
  pendingWithdrawals: PendingWithdrawal[];
}

export interface PendingWithdrawal {
  withdrawalId: string;
  recipient: string;
  amount: bigint;
  requestedAt: number;
  availableAt: number;
}

export interface PriceData {
  // Display-only last observation; stale quotes must not override account risk.
  isStale?: boolean;
  // Venue observations expire for calculations without clearing cached display values.
  expiresAt?: number;
  venueStatistics?: {
    venueSymbol?: string;
    // Native last trade, absent when the venue supplies only a mark.
    lastPrice?: number;
    oraclePrice?: number;
    priceChangePercent?: number;
    quoteVolume24h?: number;
    openInterestNotional?: number;
    high24h?: number;
    low24h?: number;
  };
  // A mark-only quote must not be presented as ticker statistics or an oracle.
  markOnly?: boolean;
  symbol: Symbol;
  price: number;
  markPrice?: number;
  priceChangePercent: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  fundingRate?: number;
  fundingIntervalHours?: number;
  lastUpdated: number;
  nextFundingTime?: number;
}

export type UIOrderType = "MARKET" | "LIMIT";

export interface MarginInfo {
  allocated: string;
  available: string;
  estimatedOrderReserve: string;
  required: string;
  hasEnough: boolean;
  hasValidQuantity: boolean;
  derivedQuantity: string;
  notionalValue: string;
}
