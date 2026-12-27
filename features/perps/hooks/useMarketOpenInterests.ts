import { isPriceStale } from "@/features/perps/utils/priceFreshness";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import type { VenueMarketDetails } from "@/features/perps/api/multivenue";
import type { MarketID } from "@/features/perps/types";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { MARKET_DETAILS_MAX_AGE_MS, marketDetailsQueryOptions } from "./marketDetailsQuery";
import { useVenuePrices } from "./useVenuePrices";

export function useMarketOpenInterests(visibleMarkets: readonly MarketID[], enabled = true) {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const partnerChainKey = useCurrentPartnerChainKey();
  const markets = useMemo(() => {
    if (!enabled) return [];
    const unique = new Map<string, MarketID>();
    for (const market of visibleMarkets) {
      if (market.venue !== "BINANCE") continue;
      unique.set(JSON.stringify([market.venue, market.symbol, market.venueSymbol]), market);
    }
    return [...unique.values()];
  }, [visibleMarkets, enabled]);
  const active = markets.length > 0;
  const { data: prices } = useVenuePrices();
  const eligible = markets.filter((market) => {
    const price = prices[`${market.venue}:${market.symbol}`];
    const mark = price?.markPrice;
    return price && !isPriceStale(price) && price.venueStatistics?.venueSymbol === market.venueSymbol &&
      mark !== undefined && Number.isFinite(mark) && mark > 0;
  });
  const eligibleKeys = eligible.map((market) => JSON.stringify([partnerChainKey, market.venue, market.symbol, market.venueSymbol]));
  const eligibleSignature = JSON.stringify(eligibleKeys);
  const [visibility, setVisibility] = useState<{ signature: string; settled: string[] }>(() => ({
    signature: eligibleSignature, settled: [],
  }));
  let settled = visibility.settled;
  if (visibility.signature !== eligibleSignature) {
    // Departed or newly ineligible rows lose observers immediately. Only new
    // rows wait briefly for the initial quote sort/viewport to settle.
    settled = settled.filter((key) => eligibleKeys.includes(key));
    setVisibility({ signature: eligibleSignature, settled });
  }
  useEffect(() => {
    const keys = JSON.parse(eligibleSignature) as string[];
    if (keys.length === 0) return;
    const timer = setTimeout(() => setVisibility((previous) => previous.signature === eligibleSignature
      ? { signature: eligibleSignature, settled: keys }
      : previous), 120);
    return () => clearTimeout(timer);
  }, [eligibleSignature]);
  const queries = useQueries({
    // Removing a viewport observer aborts its queued/in-flight read unless the
    // another reader still observes that same exact market.
    queries: eligible.flatMap((market, index) => settled.includes(eligibleKeys[index])
      ? [marketDetailsQueryOptions(client, partnerChainKey, market)]
      : []),
  });
  const subscribe = useCallback((notify: () => void) => {
    let live = true;
    let scheduled = false;
    const unsubscribe = cache.subscribe((event) => {
      if (event.query.queryKey[0] !== "venueMarketDetails" || event.query.queryKey[1] !== partnerChainKey || scheduled) return;
      scheduled = true;
      // Query observers can create cache entries during another component's
      // render; publish that external-store update after the render completes.
      queueMicrotask(() => {
        scheduled = false;
        if (live) notify();
      });
    });
    return () => { live = false; unsubscribe(); };
  }, [cache, partnerChainKey]);
  const getSnapshot = useCallback(() => cache.findAll({ queryKey: ["venueMarketDetails", partnerChainKey] })
    .map((query) => `${query.queryHash}:${query.state.dataUpdateCount}:${query.state.errorUpdateCount}:${query.state.status}`)
    .join("|"), [cache, partnerChainKey]);
  // Also react to shared-reader results and loaded rows outside the viewport.
  const cacheVersion = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const cached = useMemo(() => cacheVersion
    ? cache.findAll({ queryKey: ["venueMarketDetails", partnerChainKey] })
    : [], [cache, partnerChainKey, cacheVersion]);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const now = Math.max(clockNow, ...cached.map((query) => query.state.dataUpdatedAt));
  useEffect(() => {
    if (!active) return;
    const nextExpiry = Math.min(...cached
      .map((query) => (query.state.data as VenueMarketDetails | undefined)?.updatedAt)
      .filter((updatedAt): updatedAt is number => Number.isFinite(updatedAt))
      .map((updatedAt) => updatedAt + MARKET_DETAILS_MAX_AGE_MS)
      .filter((expiry) => expiry > now));
    if (!Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(() => setClockNow(Date.now()), Math.max(0, nextExpiry - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [active, cached, now]);

  const data: Record<string, number> = {};
  if (active) {
    for (const query of cached) {
      const details = query.state.data as VenueMarketDetails | undefined;
      if (query.state.status !== "success" || !details || details.schemaVersion !== 2 || details.status !== "fresh" ||
          !Number.isFinite(details.updatedAt) || details.updatedAt <= 0 || now - details.updatedAt >= MARKET_DETAILS_MAX_AGE_MS) continue;
      const market = details.market;
      if (market.venue !== "BINANCE" || query.queryKey[2] !== market.venue ||
          query.queryKey[3] !== market.symbol || query.queryKey[4] !== market.venueSymbol) continue;
      const visibleMarket = markets.find((entry) => entry.symbol === market.symbol);
      if (visibleMarket && visibleMarket.venueSymbol !== market.venueSymbol) continue;
      const price = prices[`${market.venue}:${market.symbol}`];
      const mark = price?.markPrice;
      if (!price || isPriceStale(price) || price.venueStatistics?.venueSymbol !== market.venueSymbol ||
          mark === undefined || !Number.isFinite(mark) || mark <= 0 || !details.openInterest?.trim()) continue;
      const interest = Number(details.openInterest);
      const notional = interest * mark;
      if (Number.isFinite(interest) && interest >= 0 && Number.isFinite(notional)) {
        data[`${market.symbol}:${market.venue}`] = notional;
      }
    }
  }
  return {
    data,
    isLoading: active && (eligibleKeys.some((key) => !settled.includes(key)) || queries.some((query) => query.isLoading)),
    isError: active && queries.some((query) => query.isError),
  };
}
