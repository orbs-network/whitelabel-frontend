import { useQuery } from "@tanstack/react-query";
import { BINANCE_CONFIG } from "@/features/perps/config/constants";
import type { Venue } from "@/features/perps/types";
import { DEFAULT_PRICE_SOURCE } from "@/features/perps/config/constants";
import { useVenueMarketData } from "./useVenueMarketData";
import { fetchBinanceCategories, fetchHyperliquidCategories } from "@/features/perps/components/marketCategories";

export function useMarketCategories(venue: Venue | null, enabled: boolean) {
  const priceSource = DEFAULT_PRICE_SOURCE;
  const { data: venueData, isError: venueError } = useVenueMarketData((enabled && venue === "BINANCE") || venue === "HYPERLIQUID");
  const networks = new Set(venueData?.filter(({ market }) => market.venue === venue)
    .map(({ streamNetwork }) => streamNetwork));
  const venueNetwork = networks.size === 1 ? [...networks][0] : undefined;
  const network = venue === null ? priceSource : venueNetwork;
  const validNetwork = network === "mainnet" || network === "testnet" ? network : undefined;
  const query = useQuery({
    queryKey: ["binanceMarketCategories", validNetwork],
    enabled: enabled && venue !== "HYPERLIQUID" && !!validNetwork,
    queryFn: ({ signal }) => fetchBinanceCategories(BINANCE_CONFIG[validNetwork!].futuresRestUrl, signal),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: 1,
  });
  const hyperliquid = useQuery({
    queryKey: ["hyperliquidMarketCategories", validNetwork],
    enabled: venue === "HYPERLIQUID" && !!validNetwork,
    queryFn: ({ signal }) => fetchHyperliquidCategories(validNetwork!, signal),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: 1,
  });
  return {
    data: query.data,
    hyperliquid: venue === "HYPERLIQUID" && !venueError && !hyperliquid.isError ? hyperliquid.data : undefined,
    observedAt: query.dataUpdatedAt,
    isLoading: enabled && venue !== "HYPERLIQUID" && !venueError && (!validNetwork || query.isLoading),
    isError: enabled && venue !== "HYPERLIQUID" && (venueError || query.isError || (venue === "BINANCE" && !!venueData && !validNetwork)),
  };
}
