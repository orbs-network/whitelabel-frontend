import { useMemo } from "react";
import { useTeeConfig } from "./useTeeConfig";
import { getDisplaySymbol } from "@/features/perps/lib/utils";
import type { Venue } from "@/features/perps/types";
import { resolveVenueMarket, resolveVenueUserRisk } from "@/features/perps/utils/venueMarkets";
import type { SymbolConfig } from "@/features/perps/api/tee";

type SymbolConfigResult = Partial<SymbolConfig> & {
  isLoading: boolean;
  isLoaded: boolean;
};

export function useSymbolConfig(symbol = "", venue?: Venue | null): SymbolConfigResult {
  const { data: config, isLoading } = useTeeConfig();

  return useMemo(() => {
    if (!symbol) {
      return { isLoading, isLoaded: !!config };
    }

    const target = getDisplaySymbol(symbol);
    const entry = Object.entries(config?.symbolConfigs ?? {}).find(
      ([key]) => getDisplaySymbol(key) === target,
    );

    if (venue !== undefined) {
      const market = venue ? resolveVenueMarket(config, symbol, venue)?.market : undefined;
      const risk = market ? resolveVenueUserRisk(config, market) : undefined;
      return {
        ...(entry?.[1] ?? {}),
        maxLeverage: risk?.maxLeverage,
        defaultLeverage: risk?.defaultLeverage,
        mmBrackets: risk?.mmBrackets ?? [],
        isLoading,
        isLoaded: !!risk,
      };
    }
    return {
      ...(entry?.[1] ?? {}),
      isLoading,
      isLoaded: !!config,
    };
  }, [symbol, venue, config, isLoading]);
}
