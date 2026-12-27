import { isPriceStale } from "@/features/perps/utils/priceFreshness";
import { useMemo } from "react";
import { useTradingMarkets } from "@/features/perps/hooks/useTradingMarkets";
import { useVenuePricesFor } from "@/features/perps/hooks/useVenuePrices";
import type { PriceData } from "@/features/perps/types";
import { getVenueComparisonMarkets, type VenueComparisonMarket } from "./venueComparisonMarkets";
import { useHyperliquidLastTrade } from "./useHyperliquidLastTrade";

export interface VenueComparisonRow {
  market: VenueComparisonMarket;
  price?: PriceData;
  priceKind: "last" | "mark";
  openInterestNotional?: number;
  status: "fresh" | "stale" | "unavailable";
}

export function useVenueComparison(symbol: string, open: boolean) {
  const catalog = useTradingMarkets();
  const markets = useMemo(
    () => getVenueComparisonMarkets(catalog.data, symbol),
    [catalog.data, symbol],
  );
  const isAvailable = markets.length >= 2;
  const active = open && isAvailable;
  const requested = useMemo(() => active ? markets : [], [active, markets]);
  // Only the compared markets: other markets' ticks do not re-render the dialog.
  const prices = useVenuePricesFor(requested);
  const hyperliquidLast = useHyperliquidLastTrade(markets.find((market) => market.venue === "HYPERLIQUID"), active);
  const rows: VenueComparisonRow[] = markets.map((market) => {
    const observation = active ? prices.data[`${market.venue}:${market.symbol}`] : undefined;
    const matchingPrice = observation?.venueStatistics?.venueSymbol === market.venueSymbol &&
      Number.isFinite(observation.markPrice) && observation.markPrice! > 0 &&
      Number.isFinite(observation.price) && observation.price > 0
      ? observation
      : undefined;
    const price = matchingPrice && market.venue === "HYPERLIQUID" && hyperliquidLast !== undefined
      ? { ...matchingPrice, venueStatistics: { ...matchingPrice.venueStatistics!, lastPrice: hyperliquidLast } }
      : matchingPrice;
    const status = !price ? "unavailable" : isPriceStale(price) ? "stale" : "fresh";
    const interest = status === "fresh"
      ? price?.venueStatistics?.openInterestNotional
      : undefined;
    const last = price?.venueStatistics?.lastPrice;
    return {
      market,
      price,
      priceKind: last !== undefined && Number.isFinite(last) && last > 0 ? "last" : "mark",
      openInterestNotional: interest !== undefined && Number.isFinite(interest) && interest >= 0 ? interest : undefined,
      status,
    };
  });
  return {
    markets,
    rows,
    isAvailable,
    isLoading: catalog.isLoading || (active && prices.isLoading),
    isError: active && prices.isError,
  };
}
