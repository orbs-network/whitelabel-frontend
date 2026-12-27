import { useCallback } from "react";
import type { VenueMark } from "@/features/perps/api/multivenue";
import type { MarketID } from "@/features/perps/types";
import { useVenueMarketData } from "./useVenueMarketData";

export function useVenueStreamNetwork(market?: MarketID) {
  const { venue, symbol, venueSymbol } = market ?? {};
  const select = useCallback((entries: VenueMark[]) => entries.find(({ market: source }) =>
    source.venue === venue && source.symbol === symbol && source.venueSymbol === venueSymbol,
  )?.streamNetwork, [venue, symbol, venueSymbol]);
  return useVenueMarketData(!!market, select).data;
}
