import { getDisplaySymbol } from "@/features/perps/lib/utils";
import type { Venue } from "@/features/perps/types";

// Venue labels are presentation only; canonical symbols still identify trades.
export function marketDisplaySymbol(market: {
  symbol: string;
  venue?: Venue | null;
  venueSymbol?: string;
}): string {
  if (market.venue === "HYPERLIQUID") {
    return `${market.venueSymbol?.trim() || getDisplaySymbol(market.symbol)}-USD`;
  }
  return market.symbol;
}
