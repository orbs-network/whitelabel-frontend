import BN from "perps-bignumber";
import type { OrderSide, Venue } from "@/features/perps/types";

export interface VenueBookSnapshot {
  venue: Venue;
  quote: string;
  // [price, quantity] decimal strings, best level first.
  bids: readonly (readonly [string, string])[];
  asks: readonly (readonly [string, string])[];
  // The venue's own book time in milliseconds.
  timestamp: number;
}

export type VenueExecutionSavings =
  | { status: "savings"; venue: Venue; amount: string }
  | { status: "none" }
  | { status: "unavailable" };

// A saving is shown only when it is worth acting on.
export const MIN_SAVINGS_USD = new BN("0.5");
export const MIN_SAVINGS_FRACTION = new BN("0.0001");
// Books further apart than this are not compared with each other. The backend
// already rejects stale books; Hyperliquid's book time is its last change and
// was observed up to ~4 s behind Binance's on staging, so 2 s would hide most estimates.
export const MAX_BOOK_SKEW_MS = 5_000;

const DOLLAR_QUOTES = new Set(["USD", "USDT", "USDC"]);
const UNAVAILABLE: VenueExecutionSavings = { status: "unavailable" };

function positive(value: string) {
  const result = new BN(value);
  return result.isFinite() && result.gt(0) ? result : null;
}

// Price paid (buy, asks) or received (sell, bids) for `quantity`, filled level
// by level. Returns null when the visible book cannot fill the whole quantity
// or its levels are malformed or out of order.
export function fillNotional(levels: VenueBookSnapshot["asks"], quantity: BN, side: OrderSide): BN | null {
  let remaining = quantity;
  let notional = new BN(0);
  let previous: BN | null = null;
  for (const [rawPrice, rawSize] of levels) {
    const price = positive(rawPrice);
    const size = positive(rawSize);
    if (!price || !size) return null;
    if (previous && (side === "BUY" ? price.lte(previous) : price.gte(previous))) return null;
    previous = price;
    const take = BN.min(remaining, size);
    notional = notional.plus(take.times(price));
    remaining = remaining.minus(take);
    if (remaining.isZero()) return notional;
  }
  return null;
}

// All-in amount for the order: cost for a buy (lower is better), proceeds for
// a sell (higher is better), after the account's trading fee.
function allIn(book: VenueBookSnapshot, side: OrderSide, quantity: BN, feeRate: BN) {
  const notional = fillNotional(side === "BUY" ? book.asks : book.bids, quantity, side);
  if (!notional) return null;
  const fee = notional.times(feeRate);
  return { notional, total: side === "BUY" ? notional.plus(fee) : notional.minus(fee) };
}

// The size typed in the order form, in coins, before the account can size the
// order (for example while disconnected). Display only; never an order size.
export function typedComparisonQuantity(value: string, unit: "asset" | "usd", price: string | number): string {
  try {
    const input = new BN(value);
    if (!input.isFinite() || !input.gt(0)) return "0";
    if (unit === "asset") return input.toFixed();
    const mark = new BN(price);
    return mark.isFinite() && mark.gt(0) ? input.div(mark).toFixed() : "0";
  } catch { return "0"; }
}

// Display estimate only: it never sizes, prices or authorizes an order.
// USD, USDT and USDC are treated at dollar parity; funding is excluded.
export function getVenueExecutionSavings({ currentVenue, side, quantity, feeRateBps, books }: {
  currentVenue: Venue | null;
  side: OrderSide;
  quantity: string;
  feeRateBps: number | undefined;
  books: readonly VenueBookSnapshot[];
}): VenueExecutionSavings {
  let size: BN;
  try { size = new BN(quantity); } catch { return UNAVAILABLE; }
  if (!size.isFinite() || !size.gt(0)) return UNAVAILABLE;
  if (feeRateBps === undefined || !Number.isInteger(feeRateBps) || feeRateBps < 0 || feeRateBps > 10_000) return UNAVAILABLE;
  const feeRate = new BN(feeRateBps).div(10_000);
  const current = books.find((book) => book.venue === currentVenue);
  if (!current || !DOLLAR_QUOTES.has(current.quote)) return UNAVAILABLE;
  const here = allIn(current, side, size, feeRate);
  if (!here) return UNAVAILABLE;

  let compared = false;
  let best: { venue: Venue; amount: BN } | null = null;
  for (const book of books) {
    if (book.venue === current.venue || !DOLLAR_QUOTES.has(book.quote)) continue;
    if (!Number.isFinite(book.timestamp) || Math.abs(book.timestamp - current.timestamp) > MAX_BOOK_SKEW_MS) continue;
    const there = allIn(book, side, size, feeRate);
    if (!there) continue;
    compared = true;
    const amount = side === "BUY" ? here.total.minus(there.total) : there.total.minus(here.total);
    if (!best || amount.gt(best.amount)) best = { venue: book.venue, amount };
  }
  if (!compared) return UNAVAILABLE;
  const threshold = BN.max(MIN_SAVINGS_USD, here.notional.times(MIN_SAVINGS_FRACTION));
  if (!best || best.amount.lt(threshold)) return { status: "none" };
  // Round down so the saving is never overstated.
  return { status: "savings", venue: best.venue, amount: best.amount.toFixed(2, BN.ROUND_DOWN) };
}
