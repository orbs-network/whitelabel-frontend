import type { TradingMarket } from "@/features/perps/hooks/useTradingMarkets";
import type { Venue } from "@/features/perps/types";

export interface VenueComparisonMarket extends TradingMarket {
  venue: Venue;
  venueSymbol: string;
}

// Discovery follows the agreed catalog. Quotes
// never make a hidden, legacy or differently named market eligible.
export function getVenueComparisonMarkets(
  catalog: readonly TradingMarket[],
  symbol: string,
): VenueComparisonMarket[] {
  if (!symbol) return [];
  const markets = new Map<Venue, VenueComparisonMarket>();
  const ambiguous = new Set<Venue>();
  for (const market of catalog) {
    const venue = market.venue;
    const native = market.venueSymbol;
    if (market.symbol !== symbol || (venue !== "BINANCE" && venue !== "HYPERLIQUID") ||
        !native || native.trim() !== native) continue;
    const previous = markets.get(venue);
    if (previous && previous.venueSymbol !== native) ambiguous.add(venue);
    else if (!previous) markets.set(venue, { ...market, venue, venueSymbol: native });
  }
  return (["BINANCE", "HYPERLIQUID"] as const).flatMap((venue) => {
    const market = markets.get(venue);
    return market && !ambiguous.has(venue) ? [market] : [];
  });
}
