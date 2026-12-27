import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { API_URL } from "@/features/perps/config/constants";
import type { VenueMark } from "@/features/perps/api/multivenue";
import { binanceWs } from "@/features/perps/lib/binance/wsClient";
import { getBinanceVenueStreamConfig } from "@/features/perps/lib/binance/venueStream";
import { getHyperliquidStreamUrl, subscribeHyperliquid } from "@/features/perps/lib/hyperliquid/stream";
import { binanceVenueTick, binanceVenueFundingTick, hyperliquidVenueTick, hyperliquidVenueTickerTick, indexBinanceMessages, venuePriceKey, mergeVenueStreamTicks, type VenueStreamPrices, type VenuePriceTick } from "@/features/perps/lib/venuePriceStream";
import { usePageVisible } from "./usePageVisible";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { venueMarketDataQueryOptions } from "./venueMarketDataQuery";

type SharedFeed = { readers: number; stop: () => void };
const feeds = new WeakMap<QueryClient, Map<string, SharedFeed>>();
const sourceTargets = new WeakMap<VenueMark[], string>();
const EMPTY_PRICES: VenueStreamPrices = {};

function getSourceTargets(snapshots: VenueMark[] | undefined) {
  if (!snapshots) return "[]";
  let targets = sourceTargets.get(snapshots);
  if (!targets) {
    targets = JSON.stringify(snapshots.filter((source) => source.streamNetwork || source.markStreamNetwork)
      .map(({market, streamNetwork, markStreamNetwork}) => ({market, streamNetwork, markStreamNetwork}))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
    sourceTargets.set(snapshots, targets);
  }
  return targets;
}

// Socket sharing alone does not share the ingestion callbacks. Hold one set of
// callbacks per QueryClient/lane/catalog, until its last mounted reader leaves.
function acquireFeed(client: QueryClient, queryKey: readonly string[], targets: string) {
  let activeFeeds = feeds.get(client);
  if (!activeFeeds) { activeFeeds = new Map(); feeds.set(client, activeFeeds); }
  const key = JSON.stringify([queryKey, targets]);
  let feed = activeFeeds.get(key);
  if (!feed) {
    feed = { readers: 0, stop: subscribeNativePrices(client, queryKey, targets) };
    activeFeeds.set(key, feed);
  }
  feed.readers++;
  return () => {
    if (--feed.readers === 0) { feed.stop(); activeFeeds.delete(key); }
  };
}

function subscribeNativePrices(queryClient: QueryClient, queryKey: readonly string[], targets: string) {
  const sources: VenueMark[] = JSON.parse(targets);
  const marketDataKey = venueMarketDataQueryOptions(queryClient, queryKey[1]).queryKey;
  let lastSnapshots: VenueMark[] | undefined;
  let fundingSources = new Map<string, VenueMark>();
  let active = true;
  const stops: (() => void)[] = [];
  let frame: number | undefined;
  let pending: {source: VenueMark; tick: VenuePriceTick}[] = [];
  const update = (ticks: {source: VenueMark; tick: VenuePriceTick}[]) => {
    if (!active || ticks.length === 0) return;
    pending.push(...ticks);
    if (frame !== undefined) return;
    // Publish once per display frame, retaining each venue's original event time.
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (!active) return;
      const batch = pending;
      pending = [];
      queryClient.setQueryData<VenueStreamPrices>(queryKey, (previous) => mergeVenueStreamTicks(previous, batch));
    });
  };
  for (const network of ["mainnet", "testnet"] as const) {
    const binance = new Map(sources.filter((source) => source.market.venue === "BINANCE" &&
      (source.streamNetwork === network || source.markStreamNetwork === network)).map((source) => [source.market.venueSymbol, source]));
    const config = getBinanceVenueStreamConfig(network);
    if (binance.size > 0 && config) {
      for (const stream of ["!ticker@arr", "!markPrice@arr@1s"]) {
        if (stream === "!ticker@arr" && ![...binance.values()].some((s) => s.streamNetwork === network)) continue;
        try {
          stops.push(binanceWs.subscribe(`${config.futuresMarketWsUrl}/${stream}`, {onMessage: (message) => {
            const indexed = indexBinanceMessages(message);
            if (!indexed) return;
            // Subscription targets contain identity only. Index the latest REST
            // schedule once per snapshot for all funding frames on this feed.
            if (stream === "!markPrice@arr@1s") {
              const snapshots = queryClient.getQueryData(marketDataKey);
              if (snapshots !== lastSnapshots) {
                lastSnapshots = snapshots;
                fundingSources = new Map((snapshots ?? []).map(mark => [venuePriceKey(mark), mark]));
              }
            }
            const ticks: {source: VenueMark; tick: VenuePriceTick}[] = [];
            for (const source of binance.values()) {
              const value = indexed.get(source.market.venueSymbol);
              if (!value) continue;
              const tick = binanceVenueTick(value, source);
              if (tick && (tick.kind === "mark" ? source.markStreamNetwork === network : source.streamNetwork === network)) ticks.push({source, tick});
              if (source.streamNetwork === network) {
                const funding = binanceVenueFundingTick(value, source);
                const snapshot = fundingSources.get(venuePriceKey(source));
                if (funding && snapshot?.streamNetwork === network && snapshot.market.venueSymbol === source.market.venueSymbol) {
                  ticks.push({source: snapshot, tick: funding});
                }
              }
            }
            update(ticks);
          }}));
        } catch { /* HTTP snapshots remain active when native sockets are unavailable. */ }
      }
    }
    const url = getHyperliquidStreamUrl(network);
    if (url) {
      for (const source of sources.filter((s) => s.market.venue === "HYPERLIQUID" && (s.streamNetwork === network || s.markStreamNetwork === network))) {
        try {
          stops.push(subscribeHyperliquid(url, {type: "activeAssetCtx", coin: source.market.venueSymbol}, (context, at) => {
            const ticks: {source: VenueMark; tick: VenuePriceTick}[] = [];
            const mark = source.markStreamNetwork === network && hyperliquidVenueTick(context, source, at);
            const ticker = source.streamNetwork === network && hyperliquidVenueTickerTick(context, source, at);
            if (mark) ticks.push({source, tick: mark});
            if (ticker) ticks.push({source, tick: ticker});
            update(ticks);
          }));
        } catch { /* Keep the matching backend's HTTP fallback. */ }
      }
    }
  }
  return () => {
    active = false;
    if (frame !== undefined) cancelAnimationFrame(frame);
    pending = [];
    stops.forEach((stop) => stop());
  };
}

export function useVenuePriceStream<T>(snapshots: VenueMark[] | undefined, select: (prices: VenueStreamPrices) => T) {
  const partnerChainKey = useCurrentPartnerChainKey();
  const queryClient = useQueryClient();
  const visible = usePageVisible();
  const queryKey = useMemo(() => ["venueStreamPrices", partnerChainKey, API_URL], [partnerChainKey]);
  const targets = getSourceTargets(snapshots);
  const cache = useQuery({queryKey, queryFn: () => EMPTY_PRICES, enabled: false, initialData: EMPTY_PRICES, select});
  useEffect(() => {
    if (!visible || targets === "[]") return;
    return acquireFeed(queryClient, queryKey, targets);
  }, [targets, queryClient, queryKey, visible]);
  return cache.data;
}
