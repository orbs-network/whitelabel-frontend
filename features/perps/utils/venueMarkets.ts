import type { SystemConfig, VenueUserRisk } from "../api/tee";
import type { MarketID, Order, Position, Venue } from "../types";

export interface SelectableVenueMarket {
  market: MarketID;
  allocationPct: number;
  openEnabled: boolean;
}

export function selectableVenueMarkets(config: SystemConfig | undefined, symbol: string): SelectableVenueMarket[] {
  const policy = config?.multiVenue?.markets[symbol];
  if (!policy || policy.canonicalSymbol !== symbol) return [];
  const hlPct = policy.allocation.hyperliquidPct;
  if (!Number.isInteger(hlPct) || hlPct < 0 || hlPct > 100) return [];
  const entries: SelectableVenueMarket[] = [
    {
      market: { venue: "BINANCE", symbol, venueSymbol: policy.binanceVenueSymbol },
      allocationPct: 100 - hlPct,
      openEnabled: policy.binanceOpenEnabled,
    },
    {
      market: { venue: "HYPERLIQUID", symbol, venueSymbol: policy.hyperliquidVenueSymbol },
      allocationPct: hlPct,
      openEnabled: policy.hyperliquidOpenEnabled,
    },
  ];
  return entries.filter((entry) => entry.market.venueSymbol.trim() !== "");
}

export function resolveVenueMarket(config: SystemConfig | undefined, symbol: string, venue: Venue): SelectableVenueMarket | undefined {
  return selectableVenueMarkets(config, symbol).find((entry) => entry.market.venue === venue);
}

export function marketIDFromPosition(position: Position): MarketID | undefined {
  if (!position.venue || !position.venueSymbol) return undefined;
  return { venue: position.venue, symbol: position.symbol, venueSymbol: position.venueSymbol };
}

export function marketIDFromOrder(order: Order): MarketID | undefined {
  if (!order.venue || !order.venueSymbol) return undefined;
  return { venue: order.venue, symbol: order.symbol, venueSymbol: order.venueSymbol };
}

// User risk belongs to the exact signed venue market, never the legacy symbol.
export function resolveVenueUserRisk(config: SystemConfig | undefined, market: MarketID): VenueUserRisk | undefined {
  const policy = config?.multiVenue?.markets[market.symbol];
  if (!policy || policy.canonicalSymbol !== market.symbol) return undefined;
  const expected = market.venue === "BINANCE" ? policy.binanceVenueSymbol : policy.hyperliquidVenueSymbol;
  if (!expected || market.venueSymbol !== expected) return undefined;
  const risk = policy.userRisk?.[market.venue];
  if (!risk || !Number.isInteger(risk.maxLeverage) || risk.maxLeverage < 1 || risk.maxLeverage > 200 ||
      !Number.isInteger(risk.defaultLeverage) || risk.defaultLeverage < 1 || risk.defaultLeverage > risk.maxLeverage ||
      !risk.mmBrackets?.length) return undefined;
  return risk;
}
