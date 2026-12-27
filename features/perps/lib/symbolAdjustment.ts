// Binance contract size adjustments (share splits), T-012/T-016.
//
// While a split is in progress on this lane, the account's positions in the
// symbol are still in pre-split units (quantity, entry) but Binance already
// quotes the post-split price. Any figure computed from both (PnL, margin,
// margin ratio, liquidation price) is wrong by the split factor, so the UI
// treats such a symbol as unpriced until the lane applies the split.
//
// Sources, both lane-scoped by the hedger:
// - GET /user `priceUnavailable` (symbols without a usable price, including
//   split-held ones in `adjustingSymbols`);
// - GET /markets `adjustment` per symbol ("close_only" | "in_progress").
import axios from "axios";
import type { MarketInfo, MarketAdjustment } from "@/features/perps/api/markets";
import type { PriceData } from "@/features/perps/types";
import { routeSlugToSymbol } from "./utils";

export type SymbolAdjustmentErrorCode =
  | "SYMBOL_ADJUSTMENT_IN_PROGRESS"
  | "SYMBOL_ADJUSTMENT_CLOSE_ONLY"
  | "SYMBOL_ADJUSTMENT_PENDING"
  | "SYMBOL_CLOSE_ONLY";

const ADJUSTMENT_ERROR_MESSAGES: Record<SymbolAdjustmentErrorCode, string> = {
  SYMBOL_ADJUSTMENT_IN_PROGRESS:
    "Binance is adjusting this contract's size (share split). Trading resumes when the adjustment is applied.",
  SYMBOL_ADJUSTMENT_PENDING:
    "Binance is adjusting this contract's size (share split). Trading resumes when the adjustment is applied.",
  SYMBOL_ADJUSTMENT_CLOSE_ONLY:
    "A contract size adjustment (share split) is coming up: only closing orders are accepted for this market.",
  SYMBOL_CLOSE_ONLY:
    "This market is close-only: only orders that reduce your position are accepted.",
};

export function adjustmentMessage(adjustment: MarketAdjustment) {
  return ADJUSTMENT_ERROR_MESSAGES[adjustment === "in_progress"
    ? "SYMBOL_ADJUSTMENT_IN_PROGRESS" : "SYMBOL_ADJUSTMENT_CLOSE_ONLY"];
}

export const ADJUSTMENT_UNPRICED_MESSAGE =
  "Contract size adjustment in progress: PnL and margin for this market are shown once the adjustment is applied.";

/** The friendly explanation for a split/close-only refusal, or undefined. */
export function getSymbolAdjustmentErrorDescription(
  error: unknown,
  t: (value: string) => string = (value) => value,
): string | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const code = (error.response?.data as { code?: string } | undefined)?.code;
  if (!code || !Object.hasOwn(ADJUSTMENT_ERROR_MESSAGES, code)) return undefined;
  return t(ADJUSTMENT_ERROR_MESSAGES[code as SymbolAdjustmentErrorCode]);
}

/**
 * Full-symbol key used for every split lookup: a split on XUSDT never marks
 * XUSDC (review P3-7). A bare display symbol ("SNDK") reads as its USDT
 * market, the platform's default quote.
 */
function key(symbol: string): string {
  return routeSlugToSymbol(symbol);
}

/** The lane's adjustment status for symbol from GET /markets. */
export function getMarketAdjustment(
  markets: MarketInfo[] | undefined,
  symbol: string | undefined,
): MarketAdjustment | undefined {
  if (!markets || !symbol) return undefined;
  const target = key(symbol);
  return markets.find((market) => key(market.symbol) === target)?.adjustment;
}

/**
 * The full symbols whose live price must not be combined with the
 * account's positions: every symbol the hedger reported unpriced for this
 * account, and every market the lane reports "in_progress".
 */
export function collectUnpricedSymbols(
  priceUnavailableSymbols: readonly string[] | undefined,
  markets: MarketInfo[] | undefined,
): Set<string> {
  const out = new Set<string>();
  for (const symbol of priceUnavailableSymbols ?? []) out.add(key(symbol));
  for (const market of markets ?? []) {
    if (market.adjustment === "in_progress") out.add(key(market.symbol));
  }
  return out;
}

export function isSymbolUnpriced(unpriced: ReadonlySet<string>, symbol: string): boolean {
  return unpriced.size > 0 && unpriced.has(key(symbol));
}

/** prices without the unpriced symbols (same object when nothing is dropped). */
export function withoutUnpricedPrices(
  prices: Record<string, PriceData>,
  unpriced: ReadonlySet<string>,
): Record<string, PriceData> {
  if (unpriced.size === 0) return prices;
  let dropped = false;
  const out: Record<string, PriceData> = {};
  for (const [symbol, data] of Object.entries(prices)) {
    const bareSymbol = symbol.includes(":") ? symbol.slice(symbol.indexOf(":") + 1) : symbol;
    if (unpriced.has(key(bareSymbol))) {
      dropped = true;
      continue;
    }
    out[symbol] = data;
  }
  return dropped ? out : prices;
}

/**
 * Whether the order form must refuse to send this order on its own: nothing
 * while the adjustment is in progress, and only reducing orders in the
 * close-only window. The hedger and the TEE enforce the same rule.
 */
export function isOrderBlockedByAdjustment(
  adjustment: MarketAdjustment | undefined,
  reducing: boolean,
): boolean {
  if (adjustment === "in_progress") return true;
  if (adjustment === "close_only") return !reducing;
  return false;
}
