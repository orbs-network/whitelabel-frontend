import { useMemo } from "react";
import type { MarketInfo } from "@/features/perps/api/markets";
import type { Venue } from "@/features/perps/types";
import type { SystemConfig } from "@/features/perps/api/tee";
import type { SelectableVenueMarket } from "@/features/perps/utils/venueMarkets";
import { configuredMarketMetadata } from "@/features/perps/utils/marketMetadata";
import { useMarkets } from "./useMarkets";
import { useMultiVenueCapabilities } from "./useMultiVenueCapabilities";

export interface TradingMarket extends MarketInfo {
  venue?: Venue;
  venueSymbol?: string;
  openEnabled?: boolean;
}

export const venueLabel = (venue: Venue) => venue === "HYPERLIQUID" ? "Hyperliquid" : "Binance";
export const tradingMarketKey = (market: Pick<TradingMarket, "symbol" | "venue">) =>
  market.venue ? `${market.symbol}:${market.venue}` : market.symbol;

// The signed venue catalog is authoritative. A Hyperliquid-only market need
// not occur in the legacy Binance metadata response.
export function buildVenueTradingMarkets(
  entries: SelectableVenueMarket[],
  metadata: MarketInfo[] | undefined,
  symbolConfigs: SystemConfig["symbolConfigs"] | undefined,
): TradingMarket[] {
  const metadataBySymbol = new Map(metadata?.map((market) => [market.symbol, market]));
  return entries.flatMap((entry) => {
    let info = metadataBySymbol.get(entry.market.symbol);
    if (!info) {
      info = configuredMarketMetadata(entry.market.symbol, symbolConfigs?.[entry.market.symbol]);
    }
    if (!info) return [];
    return [{ ...info, ...entry.market, openEnabled: entry.openEnabled }];
  });
}

export function useTradingMarkets() {
  const metadata = useMarkets();
  const capabilities = useMultiVenueCapabilities();
  const data = useMemo<TradingMarket[]>(() => {
    if (capabilities.isError || !capabilities.isFetched) return [];
    if (!capabilities.enabled) return metadata.data ?? [];
    return buildVenueTradingMarkets(
      capabilities.markets,
      metadata.data, capabilities.symbolConfigs,
    );
  }, [metadata.data, capabilities.isError, capabilities.isFetched, capabilities.enabled, capabilities.markets, capabilities.symbolConfigs]);
  return { data, isUnavailable: capabilities.isError || metadata.isUnavailable, isLoading: capabilities.isLoading || (!capabilities.enabled && metadata.isLoading) };
}
