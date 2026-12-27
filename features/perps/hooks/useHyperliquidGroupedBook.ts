import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { useTradeSymbol } from "./useSelectTradeSymbol";
import { useTeeConfig } from "./useTeeConfig";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { usePageVisible } from "./usePageVisible";
import { useVenueStreamNetwork } from "./useVenueStreamNetwork";
import { useVenueMarketData } from "./useVenueMarketData";
import { resolveVenueMarket } from "@/features/perps/utils/venueMarkets";
import { buildOrderBookData, parseLevels } from "@/features/perps/utils/book";
import { freshVenueObservation } from "@/features/perps/lib/venuePriceStream";
import { hyperliquidBookLevels, type HyperliquidBook } from "@/features/perps/lib/hyperliquid/stream";

const REFRESH_MS = 2_000;
const MAX_AGE_MS = 6_000;

// Hyperliquid groups by significant figures rather than an absolute tick.
// Only use a venue grouping when it exactly represents the selected tick.
export function hyperliquidGrouping(tick: number, referencePrice?: number) {
  if (!Number.isFinite(tick) || tick <= 0 || !referencePrice || !Number.isFinite(referencePrice) || referencePrice <= 0) return undefined;
  const exponent = Math.floor(Math.log10(referencePrice));
  for (let nSigFigs = 2; nSigFigs <= 5; nSigFigs++) {
    const base = 10 ** (exponent - nSigFigs + 1);
    for (const mantissa of nSigFigs === 5 ? [1, 2, 5] : [1]) {
      if (Math.abs(base * mantissa - tick) <= tick * 1e-8) return { nSigFigs, mantissa, exponent };
    }
  }
  return undefined;
}

export function useHyperliquidGroupedBook(tick: number, referencePrice?: number) {
  const venue = useOrderFormStore((state) => state.venue);
  const { symbol } = useTradeSymbol();
  const { data: config } = useTeeConfig();
  const market = venue === "HYPERLIQUID" && symbol ? resolveVenueMarket(config, symbol, venue)?.market : undefined;
  const network = useVenueStreamNetwork(market);
  const discovery = useVenueMarketData(!!market);
  const chain = useCurrentPartnerChainKey();
  const visible = usePageVisible();
  const grouping = hyperliquidGrouping(tick, referencePrice);
  const coin = market?.venueSymbol;
  const enabled = visible && !!coin && !!grouping && (network === "mainnet" || network === "testnet");
  const query = useQuery({
    queryKey: ["hyperliquidDisplayBook", chain, network, coin, tick, grouping?.nSigFigs, grouping?.mantissa, grouping?.exponent],
    enabled,
    retry: false,
    refetchInterval: REFRESH_MS,
    queryFn: async ({ signal }) => {
      if (!coin || !grouping || (network !== "mainnet" && network !== "testnet")) throw new Error("Missing Hyperliquid book identity");
      const response = await fetch(network === "mainnet" ? "https://api.hyperliquid.xyz/info" : "https://api.hyperliquid-testnet.xyz/info", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "l2Book", coin, nSigFigs: grouping.nSigFigs, ...(grouping.nSigFigs === 5 ? { mantissa: grouping.mantissa } : {}) }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(4_000)]),
      });
      if (!response.ok) throw new Error("Hyperliquid grouped book unavailable");
      const book: HyperliquidBook = await response.json();
      const levels = hyperliquidBookLevels(book, coin);
      if (!levels || !levels.bids.length || !levels.asks.length || !freshVenueObservation(book.time, Date.now(), MAX_AGE_MS)) throw new Error("Invalid or stale Hyperliquid book");
      // A significant-figure group changes its absolute tick across powers of ten.
      // Fall back to the raw book if any returned level crosses that boundary.
      const prices = [...levels.bids, ...levels.asks].map(([price]) => Number(price));
      if (!prices.length || prices.some((price) => Math.floor(Math.log10(price)) !== grouping.exponent || Math.abs(price / tick - Math.round(price / tick)) > 1e-6)) {
        throw new Error("Hyperliquid grouping differs from selected tick");
      }
      return { book: buildOrderBookData(parseLevels(levels.bids, "bid"), parseLevels(levels.asks, "ask")), time: book.time };
    },
  });
  const [expiredAt, setExpiredAt] = useState(0);
  useEffect(() => {
    if (!enabled || !query.data) return;
    const expiresAt = query.data.time + MAX_AGE_MS;
    const timer = setTimeout(() => setExpiredAt(expiresAt), Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [enabled, query.data]);
  const book = enabled && !query.isError && query.data && query.data.time + MAX_AGE_MS > expiredAt
    ? query.data.book : undefined;
  const isLoading = !book && visible && !!market && !!grouping && (
    (!network && discovery.isLoading) || (enabled && query.isFetching && !query.isError && query.errorUpdatedAt === 0)
  );
  return { book, isLoading };
}
