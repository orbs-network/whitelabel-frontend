import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { MarketID, Venue } from "@/features/perps/types";
import {
  fetchHyperliquidSizeDecimals,
  getHyperliquidInfoUrl,
  HYPERLIQUID_MIN_NOTIONAL,
  sizeStepFromDecimals,
} from "@/features/perps/lib/hyperliquid/meta";
import { resolveVenueMarket } from "@/features/perps/utils/venueMarkets";
import { useMarket } from "./useMarkets";
import { useSymbolConfig } from "./useSymbolConfig";
import { useTeeConfig } from "./useTeeConfig";
import { useVenueStreamNetwork } from "./useVenueStreamNetwork";

export interface VenueSizeRules {
  // Decimals of the venue's size step: what the size input accepts and what
  // sizes are shown with.
  quantityPrecision: number | undefined;
  stepSize: string | undefined;
  minQty: string | undefined;
  // The venue's minimum order value in USD, when known.
  minNotional: string | undefined;
}

// szDecimals for one Hyperliquid coin, or undefined while unknown. One `meta`
// read per network, shared by every caller.
export function useHyperliquidSizeDecimals(market?: Partial<MarketID>): number | undefined {
  const hl = market?.venue === "HYPERLIQUID" && market.symbol && market.venueSymbol
    ? { venue: market.venue, symbol: market.symbol, venueSymbol: market.venueSymbol } as MarketID
    : undefined;
  const network = useVenueStreamNetwork(hl);
  // Only the network the backend publishes for this market (the hedger's own).
  // No read on a default network while it is unknown: a testnet-hedging target
  // must not size on mainnet decimals. Until then the Binance step is kept.
  const url = hl && network ? getHyperliquidInfoUrl(network) : undefined;
  const { data } = useQuery({
    queryKey: ["hyperliquidSizeDecimals", url],
    queryFn: ({ signal }) => fetchHyperliquidSizeDecimals(url!, signal),
    enabled: !!url,
    staleTime: 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
    retry: 2,
  });
  return hl ? data?.[hl.venueSymbol] : undefined;
}

// The size rules of the selected venue market. Binance keeps the signed
// symbol config (step and minimum); Hyperliquid uses its own szDecimals and
// $10 minimum. Until HL's step is known (meta not read yet or unreadable),
// the Binance step is kept, as before this change; the hedger still refuses
// a size off HL's step with its own reason.
export function useVenueSizeRules(symbol: string, venue?: Venue | null): VenueSizeRules {
  const market = useMarket(symbol);
  const symbolConfig = useSymbolConfig(symbol);
  const { data: config } = useTeeConfig();
  const hlMarket = venue === "HYPERLIQUID" ? resolveVenueMarket(config, symbol, "HYPERLIQUID")?.market : undefined;
  const szDecimals = useHyperliquidSizeDecimals(hlMarket);

  return useMemo(() => {
    const binance: VenueSizeRules = {
      quantityPrecision: market?.quantityPrecision,
      stepSize: symbolConfig?.stepSize,
      minQty: symbolConfig?.minQty,
      minNotional: symbolConfig?.minNotional,
    };
    if (venue !== "HYPERLIQUID") return binance;
    if (szDecimals === undefined) {
      return { ...binance, minQty: undefined, minNotional: HYPERLIQUID_MIN_NOTIONAL };
    }
    const step = sizeStepFromDecimals(szDecimals);
    return { quantityPrecision: szDecimals, stepSize: step, minQty: step, minNotional: HYPERLIQUID_MIN_NOTIONAL };
  }, [market?.quantityPrecision, symbolConfig?.stepSize, symbolConfig?.minQty, symbolConfig?.minNotional, venue, szDecimals]);
}
