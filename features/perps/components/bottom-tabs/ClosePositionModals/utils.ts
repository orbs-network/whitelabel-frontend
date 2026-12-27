import BN from "perps-bignumber";
import {
  fromScaledQuantity,
  normalizeQuantity,
  toDomainPrice,
} from "@/features/perps/utils/formatting";
import type { SizeUnit } from "@/features/perps/components/size-input";
import type { CreateOrderInput } from "@/features/perps/hooks/mutations/useSubmitOrder";
import { marketIDFromPosition } from "@/features/perps/utils/venueMarkets";
import type {
  MarketID,
  Order,
  OrderBookData,
  OrderSide,
  OrderStatus,
  Venue,
} from "@/features/perps/types";
import type { Position } from "@/features/perps/types";
import type { VenueDepthSnapshot } from "@/features/perps/api/multivenue";

const ACTIVE_CLOSE_REPLACE_STATUSES = new Set<OrderStatus>([
  "NEW",
  "PENDING_ACTIVATION",
  "PARTIALLY_FILLED",
]);

const FULL_CLOSE_TP_ORDER_TYPES = new Set([
  "TAKE_PROFIT",
  "TAKE_PROFIT_MARKET",
  "TAKE_PROFIT_LIMIT",
]);

const FULL_CLOSE_SL_ORDER_TYPES = new Set([
  "STOP",
  "STOP_MARKET",
  "STOP_LOSS_LIMIT",
]);

export function getBaseAsset(symbol: string): string {
  if (symbol.endsWith("USDT")) return symbol.slice(0, -4);
  if (symbol.endsWith("USDC")) return symbol.slice(0, -4);
  return symbol;
}

export function deriveCloseSizeValue(
  pct: number,
  absQuantity: BN,
  markPrice: number,
  sizeUnit: SizeUnit,
  qtyPrecision = 8,
): string {
  if (pct <= 0) return "";
  const closeQuantity = absQuantity.multipliedBy(Math.round(pct)).dividedToIntegerBy(100);
  const normalizedQuantity = normalizeQuantity(
    BigInt(closeQuantity.toFixed(0)),
    qtyPrecision,
  );
  const qtyNum = BN(fromScaledQuantity(normalizedQuantity));
  if (qtyNum.lte(0)) return "";
  if (sizeUnit === "usd") {
    const usdValue = qtyNum.multipliedBy(markPrice);
    return usdValue.gte(1)
      ? usdValue.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
      : usdValue.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  }
  return qtyNum.toFixed(qtyPrecision).replace(/0+$/, "").replace(/\.$/, "");
}

export function computeCloseQuantity(absQuantity: BN, sizePercent: number): BN {
  return absQuantity.multipliedBy(Math.round(sizePercent)).dividedToIntegerBy(100);
}

/**
 * The exact 1e8-scaled quantity a typed close size stands for. A size typed
 * in the asset is taken as typed. A size typed in USD is converted at the
 * mark and cut to the display precision, which is what the box can show.
 */
export function typedCloseQuantity(
  rawValue: string,
  sizeUnit: SizeUnit,
  markPrice: number,
  qtyPrecision = 8,
): bigint | undefined {
  const parsed = Number(rawValue);
  if (rawValue.trim() === "" || !Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }
  const typed = BN(rawValue.trim());
  if (sizeUnit === "usd") {
    if (!(markPrice > 0)) return undefined;
    return normalizeQuantity(
      BigInt(typed.dividedBy(markPrice).shiftedBy(8).integerValue(BN.ROUND_DOWN).toFixed(0)),
      qtyPrecision,
    );
  }
  return BigInt(typed.shiftedBy(8).integerValue(BN.ROUND_DOWN).toFixed(0));
}

/**
 * `typedQuantity` is the size the user typed (see typedCloseQuantity). When
 * present it is the order size, exactly: it is never re-derived from the
 * rounded percent, which would sign a different, smaller size. Without it the
 * size comes from the percent (slider and percent buttons).
 */
export function resolveCloseParams(
  absQuantity: BN,
  sizePercent: number,
  qtyPrecision: number,
  typedQuantity?: bigint,
) {
  const absQtyBigint = BigInt(absQuantity.toFixed(0));
  if (typedQuantity !== undefined) {
    const exceedsPosition = typedQuantity > absQtyBigint;
    // Typing the whole displayed size closes the whole position, including
    // any remainder below the display precision.
    const displayedFull = normalizeQuantity(absQtyBigint, qtyPrecision);
    const isFullClose =
      !exceedsPosition && typedQuantity > 0n && typedQuantity >= displayedFull;
    const quantity = isFullClose ? absQtyBigint : typedQuantity;
    return {
      quantity,
      isFullClose,
      displayQuantity: fromScaledQuantity(quantity),
      isValid: quantity > 0n && !exceedsPosition,
      exceedsPosition,
    };
  }
  const isFullClose = Math.round(sizePercent) >= 100;
  const exceedsPosition = sizePercent > 100;
  const closeQuantity = normalizeQuantity(
    BigInt(computeCloseQuantity(absQuantity, Math.min(sizePercent, 100)).toFixed(0)),
    qtyPrecision,
  );
  const quantity = isFullClose ? absQtyBigint : closeQuantity;
  const displayQuantity = fromScaledQuantity(quantity);
  const isValid = quantity > 0n && !exceedsPosition;

  return { quantity, isFullClose, displayQuantity, isValid, exceedsPosition };
}

export function buildMarketClosePositionOrder(
  position: Position,
): CreateOrderInput | null {
  if (position.quantity === 0n) return null;

  return {
    symbol: position.symbol,
    market: marketIDFromPosition(position),
    orderType: "MARKET",
    side: position.quantity > 0n ? "SELL" : "BUY",
    quantity: position.quantity > 0n ? position.quantity : -position.quantity,
    closePosition: true,
  };
}

export function buildCloseAllPositionOrders(
  positions: Position[],
): CreateOrderInput[] {
  return positions
    .map(buildMarketClosePositionOrder)
    .filter((order): order is CreateOrderInput => order !== null);
}

export function getFullCloseLimitOrdersToReplace(
  orders: Order[],
  symbol: string,
  side: OrderSide,
  venue?: Position["venue"],
) {
  return orders.filter(
    (order) =>
      order.symbol === symbol &&
      (!venue || order.venue === venue) &&
      order.side === side &&
      order.orderType === "LIMIT" &&
      order.closePosition &&
      ACTIVE_CLOSE_REPLACE_STATUSES.has(order.status),
  );
}

export function getFullCloseTpSlOrdersToReplace(
  orders: Order[],
  symbol: string,
  side: OrderSide,
  role: "take-profit" | "stop-loss",
  venue?: Position["venue"],
) {
  const orderTypes =
    role === "take-profit" ? FULL_CLOSE_TP_ORDER_TYPES : FULL_CLOSE_SL_ORDER_TYPES;

  return orders.filter(
    (order) =>
      order.symbol === symbol &&
      (!venue || order.venue === venue) &&
      order.side === side &&
      order.closePosition &&
      orderTypes.has(order.orderType) &&
      ACTIVE_CLOSE_REPLACE_STATUSES.has(order.status),
  );
}

// --- Close All -> Limit Close at Mid -------------------------------------
// Each position is priced from its own venue's book and rounded to that
// venue's tick, toward the passive side (a sell-close rounds up, a buy-close
// rounds down), so the close rests on the book instead of crossing it.

const VENUE_NAMES: Record<Venue, string> = {
  BINANCE: "Binance",
  HYPERLIQUID: "Hyperliquid",
};

interface MidQuote {
  bestBid: BN;
  bestAsk: BN;
  // Finest decimal places seen on the venue's own price levels.
  priceDecimals: number;
}

function decimalPlaces(value: string): number {
  const [, fraction = ""] = value.trim().split(".");
  return fraction.replace(/0+$/, "").length;
}

function quoteFromLevels(
  bids: readonly string[],
  asks: readonly string[],
): MidQuote | null {
  const parse = (values: readonly string[]) =>
    values.map((v) => BN(v)).filter((v) => v.isFinite() && v.gt(0));
  const bidPrices = parse(bids);
  const askPrices = parse(asks);
  if (bidPrices.length === 0 || askPrices.length === 0) return null;
  const bestBid = BN.max(...bidPrices);
  const bestAsk = BN.min(...askPrices);
  if (bestBid.gte(bestAsk)) return null;
  const priceDecimals = Math.max(0, ...[...bids, ...asks].map(decimalPlaces));
  return { bestBid, bestAsk, priceDecimals };
}

export function quoteFromVenueDepth(
  snapshot: Pick<VenueDepthSnapshot, "bids" | "asks">,
): MidQuote | null {
  return quoteFromLevels(
    snapshot.bids.map(([price]) => price),
    snapshot.asks.map(([price]) => price),
  );
}

function quoteFromOrderBook(book: OrderBookData): MidQuote | null {
  return quoteFromLevels(
    book.bids.map((level) => BN(level.price).toFixed()),
    book.asks.map((level) => BN(level.price).toFixed()),
  );
}

// Hyperliquid perp prices allow at most five significant figures and no more
// decimals than the market's own grid. The grid is read from the decimals of
// Hyperliquid's own book levels, which always lie on it.
export function hyperliquidPriceTick(mid: BN, priceDecimals: number): BN {
  // Exact decimal exponent of the leading digit (1702.55 -> 3).
  const exponent = mid.e ?? 0;
  const significantStep = BN(10).pow(exponent - 4);
  const decimalStep = BN(10).pow(-priceDecimals);
  return BN.max(significantStep, decimalStep);
}

export function binanceTick(tickSize: string | undefined, pricePrecision: number): BN {
  const parsed = tickSize ? BN(tickSize) : BN(NaN);
  if (parsed.isFinite() && parsed.gt(0)) return parsed;
  return BN(10).pow(-pricePrecision);
}

export function closeAtMidPrice(
  bestBid: BN,
  bestAsk: BN,
  side: OrderSide,
  tick: BN,
): bigint | null {
  if (!tick.isFinite() || tick.lte(0)) return null;
  const mid = bestBid.plus(bestAsk).dividedBy(2);
  const steps = mid
    .dividedBy(tick)
    .integerValue(side === "SELL" ? BN.ROUND_CEIL : BN.ROUND_FLOOR);
  const price = steps.multipliedBy(tick);
  if (!price.isFinite() || price.lte(0)) return null;
  return toDomainPrice(price);
}

export interface CloseAllAtMidDeps {
  enqueue: <T>(write: (checkScope: () => void) => Promise<T>) => Promise<T>;
  // The venue's own book for the position's venue market.
  fetchVenueDepth: (market: MarketID) => Promise<VenueDepthSnapshot>;
  // Pre-multi-venue positions (no venue market): the Binance book.
  fetchLegacyBook: (symbol: string) => Promise<OrderBookData>;
  binanceTickSize: (symbol: string) => { tickSize?: string; pricePrecision: number };
  submitOrder: (input: CreateOrderInput) => Promise<unknown>;
}

export interface CloseAllFailure {
  position: Position;
  reason: string;
}

function positionLabel(position: Position): string {
  const base = getBaseAsset(position.symbol);
  return position.venue ? `${base} (${VENUE_NAMES[position.venue]})` : base;
}

export function formatCloseAllFailures(failures: CloseAllFailure[]): string {
  return failures
    .map((failure) => `${positionLabel(failure.position)}: ${failure.reason}`)
    .join("; ");
}

async function venueMidQuote(
  position: Position,
  deps: CloseAllAtMidDeps,
): Promise<MidQuote | null> {
  const market = marketIDFromPosition(position);
  try {
    return market
      ? quoteFromVenueDepth(await deps.fetchVenueDepth(market))
      : quoteFromOrderBook(await deps.fetchLegacyBook(position.symbol));
  } catch {
    return null;
  }
}

export async function buildLimitAtMidCloseOrder(
  position: Position,
  deps: CloseAllAtMidDeps,
): Promise<CreateOrderInput> {
  const venueName = VENUE_NAMES[position.venue ?? "BINANCE"];
  const quote = await venueMidQuote(position, deps);
  if (!quote) throw new Error(`no ${venueName} mid price`);
  const side: OrderSide = position.quantity > 0n ? "SELL" : "BUY";
  const mid = quote.bestBid.plus(quote.bestAsk).dividedBy(2);
  const binance = deps.binanceTickSize(position.symbol);
  const tick =
    position.venue === "HYPERLIQUID"
      ? hyperliquidPriceTick(mid, quote.priceDecimals)
      : binanceTick(binance.tickSize, binance.pricePrecision);
  const price = closeAtMidPrice(quote.bestBid, quote.bestAsk, side, tick);
  if (price === null) throw new Error(`no ${venueName} mid price`);
  return {
    symbol: position.symbol,
    market: marketIDFromPosition(position),
    orderType: "LIMIT",
    side,
    quantity: position.quantity > 0n ? position.quantity : -position.quantity,
    price,
    closePosition: true,
  };
}

// Prices each close when its write is due. A position whose own venue has
// no mid is reported failed; it is never priced from the other venue.
export async function closeAllPositionsAtMid(
  positions: Position[],
  deps: CloseAllAtMidDeps,
  failureReason: (error: unknown) => string = (error) =>
    error instanceof Error ? error.message : String(error),
): Promise<{ failures: CloseAllFailure[] }> {
  const results = await Promise.allSettled(
    positions.map((position) =>
      deps.enqueue(async (checkScope) => {
        const input = await buildLimitAtMidCloseOrder(position, deps);
        checkScope();
        return deps.submitOrder(input);
      }),
    ),
  );
  const failures: CloseAllFailure[] = [];
  results.forEach((result, i) => {
    if (result.status === "rejected") {
      failures.push({ position: positions[i], reason: failureReason(result.reason) });
    }
  });
  return { failures };
}
