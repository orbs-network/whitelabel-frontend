import { useCallback, useMemo } from "react";
import { useParams } from "react-router-dom";
import { routeSlugToSymbol } from "@/features/perps/lib/utils";
import { tradePathForSymbol } from "@/features/perps/routes";
import { useMarket } from "./useMarkets";
import { useQuery } from "@tanstack/react-query";
import { fetchAllowedLeverageInfo } from "@/features/perps/api/markets";
import { useNavigateWithQuery } from "./useNavigation";
import type { Venue } from "@/features/perps/types";
import { useTeeConfig } from "./useTeeConfig";

export function useSelectTradeSymbol() {
  const navigateWithQuery = useNavigateWithQuery();

  return useCallback(
    (symbol: string, venue?: Venue) => {
      if (venue) navigateWithQuery(tradePathForSymbol(symbol), {venue});
      else navigateWithQuery(tradePathForSymbol(symbol));
    },
    [navigateWithQuery],
  );
}

export const useTradeSymbol = () => {
  const { symbolSlug } = useParams<{symbolSlug: string}>();
  const routeSymbol = routeSlugToSymbol(symbolSlug ?? "");
  const market = useMarket(routeSymbol);

  const symbol = market?.symbol ?? routeSymbol;
  return useMemo(() => {
    return {
      symbol,
      market,
    };
  }, [symbol, market]);
};


export function useSelectedSymbolMaxLeverage(enabled = true) {
  const { symbol } = useTradeSymbol();
  const { data: config } = useTeeConfig();

  return useQuery({
    queryKey: ["leverage-info", symbol],
    queryFn: ({ signal }) => fetchAllowedLeverageInfo(symbol, signal),
    enabled: enabled && !!symbol && !!config && !config.multiVenue,
    refetchInterval: 30_000,
    staleTime: 30_000,
    retry: 1,
    select: (data) => data.symbolMaxLeverage,
  });
}

export function useSelectedSymbolLeverageInfo() {
  const { symbol } = useTradeSymbol();
  const { data: config } = useTeeConfig();

  return useQuery({
    queryKey: ["leverage-info", symbol],
    queryFn: ({ signal }) => fetchAllowedLeverageInfo(symbol, signal),
    enabled: !!symbol && !!config && !config.multiVenue,
    refetchInterval: 30_000,
    staleTime: 30_000,
    retry: 1,
  });
}
