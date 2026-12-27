import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { useTeeConfig } from "./useTeeConfig";
import { resolveVenueMarket } from "@/features/perps/utils/venueMarkets";
import { getVenueDepth } from "@/features/perps/api/multivenue";
import {
  getHyperliquidStreamUrl,
  hyperliquidBookLevels,
  HYPERLIQUID_STREAM_QUIET_MS,
  subscribeHyperliquid,
} from "@/features/perps/lib/hyperliquid/stream";
import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DEFAULT_PRICE_SOURCE } from "@/features/perps/config/constants";
import { usePageVisible } from "./usePageVisible";
import { useMarket } from "./useMarkets";
import { useTradeSymbol } from "./useSelectTradeSymbol";
import { useBinanceApiUrls } from "./util-hooks";
import {
  fetchHedgerOrderBookSnapshot,
  fetchOrderBookSnapshot,
} from "@/features/perps/api/book";
import {
  buildOrderBookData,
  extractDepthLevels,
  getOrderBookStreamUrl,
  mergeTopDepthUpdate,
  parseLevels,
} from "@/features/perps/utils/book";
import { API_URL } from "@/features/perps/config/constants";
import { freshVenueObservation } from "@/features/perps/lib/venuePriceStream";
import { useVenueStreamNetwork } from "./useVenueStreamNetwork";
import { getBinanceVenueStreamConfig } from "@/features/perps/lib/binance/venueStream";
import { binanceWs } from "@/features/perps/lib/binance/wsClient";
import type { BinanceDepthMessage, MarketID, OrderBookData, RawDepthLevel, Venue } from "@/features/perps/types";

const REST_REFRESH_MS = 15_000;
const HEDGER_ORDER_BOOK_POLL_MS = 5_000;
const BINANCE_DEPTH_FIRST_MESSAGE_TIMEOUT_MS = 3_000;

function useSelectedOrderBookQueryKey() {
  const priceSource = DEFAULT_PRICE_SOURCE;
  const { market } = useTradeSymbol();
  const binanceSymbol = market?.symbol;
  const venue = useOrderFormStore((s) => s.venue);
  const partnerChainKey = useCurrentPartnerChainKey();
  const { data: config } = useTeeConfig();
  const selected = useMemo(() => binanceSymbol && venue ? resolveVenueMarket(config, binanceSymbol, venue)?.market : undefined, [config, binanceSymbol, venue]);

  const network = useVenueStreamNetwork(selected);
  return useMemo(
    () => ({
      queryKey: venue
        ? ["venueOrderbook", partnerChainKey, API_URL, venue, binanceSymbol, selected?.venueSymbol, network]
        : ["orderbook", priceSource, binanceSymbol],
      venue,
      multiVenue: !!config?.multiVenue,
      selected,
      network,
      binanceSymbol,
    }),
    [priceSource, binanceSymbol, venue, partnerChainKey, selected, config?.multiVenue, network],
  );
}

// --- Data hook (REST fetch + reads from cache) ---

export function useSelectedOrderBook() {
  const { futuresRestUrl } = useBinanceApiUrls();
  const { binanceSymbol, queryKey, venue, selected, multiVenue } = useSelectedOrderBookQueryKey();
  const queryClient = useQueryClient();

  const query = useQuery<OrderBookData>({
    queryKey,
    enabled: venue ? !!selected : !multiVenue && !!binanceSymbol,
    queryFn: ({ signal }) => selected
      ? venueDepthUnlessStreaming(queryClient, queryKey, selected, signal)
      : fetchOrderBookSnapshot(futuresRestUrl, binanceSymbol!, signal),
    refetchInterval: venue ? 2_000 : REST_REFRESH_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  return { ...query, data: (multiVenue && !venue) || (venue && query.isError) ? undefined : query.data };
}

export function useSymbolOrderBook(symbol?: string, venue?: Venue) {
  const { futuresRestUrl } = useBinanceApiUrls();
  const binanceSymbol = useMarket(symbol)?.symbol;
  const priceSource = DEFAULT_PRICE_SOURCE;
  const partnerChainKey = useCurrentPartnerChainKey();
  const { data: config } = useTeeConfig();
  const selected = symbol && venue ? resolveVenueMarket(config, symbol, venue)?.market : undefined;
  const queryClient = useQueryClient();
  const network = useVenueStreamNetwork(selected);
  const queryKey = useMemo(() => venue
    ? ["venueOrderbook", partnerChainKey, API_URL, venue, symbol, selected?.venueSymbol, network]
    : ["orderbook", priceSource, binanceSymbol],
  [partnerChainKey, venue, symbol, selected?.venueSymbol, network, priceSource, binanceSymbol]);
  useVenueBookSocket(selected?.venue, selected?.venueSymbol, network, queryKey);
  const query = useQuery<OrderBookData>({
    queryKey,
    enabled: venue ? !!selected : !!binanceSymbol,
    queryFn: ({ signal }) => selected ? venueDepthUnlessStreaming(queryClient, queryKey, selected, signal) : fetchOrderBookSnapshot(futuresRestUrl, binanceSymbol!, signal),
    refetchInterval: venue ? 2_000 : REST_REFRESH_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  return {...query, data: venue && query.isError ? undefined : query.data};
}

// The query object scopes freshness to the backend, lane, venue, native symbol,
// network and query client. Evicted queries release their freshness records.
const streamedBooks = new WeakMap<object, { book: OrderBookData; eventTime: number; seenAt: number }>();

async function venueDepthUnlessStreaming(
  queryClient: ReturnType<typeof useQueryClient>,
  queryKey: readonly unknown[],
  selected: MarketID,
  signal?: AbortSignal,
): Promise<OrderBookData> {
  const query = queryClient.getQueryCache().find({ queryKey, exact: true });
  if (!query) return getVenueDepth(selected, signal);
  const before = streamedBooks.get(query);
  if (before && Date.now() - before.seenAt < HYPERLIQUID_STREAM_QUIET_MS) return before.book;
  try {
    const snapshot = await getVenueDepth(selected, signal);
    const current = streamedBooks.get(query);
    return current && current !== before ? current.book : snapshot;
  } catch (error) {
    const current = streamedBooks.get(query);
    if (current && current !== before) return current.book;
    throw error;
  }
}

function isDepthSide(raw: unknown): raw is RawDepthLevel[] {
  return Array.isArray(raw) && raw.length > 0 && raw.every(level =>
    Array.isArray(level) && level.length === 2 && level.every(value =>
      typeof value === "string" && Number.isFinite(Number(value)) && Number(value) > 0));
}

function useVenueBookSocket(venue: Venue | undefined, symbol: string | undefined, network: string | undefined, queryKey: readonly unknown[]) {
  const queryClient = useQueryClient();
  const isVisible = usePageVisible();
  useEffect(() => {
    if (!venue || !symbol || !network || !isVisible) return;
    let active = true;
    const publish = (bids: RawDepthLevel[], asks: RawDepthLevel[], time: number) => {
      const receivedAt = Date.now();
      if (!active || !freshVenueObservation(time, receivedAt, HYPERLIQUID_STREAM_QUIET_MS)) return;
      const cache = queryClient.getQueryCache();
      const existing = cache.find({ queryKey, exact: true });
      const previous = existing && streamedBooks.get(existing);
      if (previous && time <= previous.eventTime) return;
      const book = buildOrderBookData(parseLevels(bids, "bid"), parseLevels(asks, "ask"));
      if (book.bids.length && book.asks.length && book.bids[0].price >= book.asks[0].price) return;
      queryClient.setQueryData(queryKey, book);
      const query = existing ?? cache.find({ queryKey, exact: true });
      if (query) streamedBooks.set(query, { book, eventTime: time, seenAt: Math.min(time, receivedAt) });
    };
    let unsubscribe: (() => void) | undefined;
    if (venue === "HYPERLIQUID") {
      const url = getHyperliquidStreamUrl(network);
      if (!url) return;
      unsubscribe = subscribeHyperliquid(url, { type: "l2Book", coin: symbol }, book => {
        const levels = hyperliquidBookLevels(book, symbol);
        if (levels) publish(levels.bids, levels.asks, book.time);
      });
    } else if (venue === "BINANCE") {
      const config = getBinanceVenueStreamConfig(network);
      if (!config) return;
      unsubscribe = binanceWs.subscribe(getOrderBookStreamUrl(config.futuresPublicWsUrl, symbol), {
        onMessage(data) {
          const msg = data as BinanceDepthMessage & { e?: string; s?: string; E: number };
          if (msg?.e !== "depthUpdate" || msg.s !== symbol || !isDepthSide(msg.b) || !isDepthSide(msg.a)) return;
          publish(msg.b, msg.a, msg.E);
        },
      });
    }
    return () => { active = false; unsubscribe?.(); };
  }, [venue, symbol, network, queryClient, queryKey, isVisible]);
}

// --- Socket hook (WS updates into query cache) ---

export function useOrderBookSocket() {
  const { binanceSymbol, queryKey, venue, multiVenue, selected, network } = useSelectedOrderBookQueryKey();
  const { futuresPublicWsUrl } = useBinanceApiUrls();
  const queryClient = useQueryClient();
  const isVisible = usePageVisible();

  useVenueBookSocket(selected?.venue, selected?.venueSymbol, network, queryKey);

  useEffect(() => {
    if (multiVenue || venue || !binanceSymbol || !isVisible) return;

    const url = getOrderBookStreamUrl(futuresPublicWsUrl, binanceSymbol);
    let stopped = false;
    let fallbackActive = false;
    let sawBinanceDepthUpdate = false;
    let fallbackProbeTimer: ReturnType<typeof setTimeout> | undefined;
    let fallbackPollTimer: ReturnType<typeof setTimeout> | undefined;

    const clearFallbackProbe = () => {
      if (fallbackProbeTimer) {
        clearTimeout(fallbackProbeTimer);
        fallbackProbeTimer = undefined;
      }
    };

    const stopFallback = () => {
      fallbackActive = false;
      if (fallbackPollTimer) {
        clearTimeout(fallbackPollTimer);
        fallbackPollTimer = undefined;
      }
    };

    const pollHedgerOrderBook = async () => {
      if (stopped || !fallbackActive) return;

      try {
        const snapshot = await fetchHedgerOrderBookSnapshot(binanceSymbol);
        if (!stopped && fallbackActive) {
          queryClient.setQueryData<OrderBookData>(queryKey, snapshot);
        }
      } catch (error) {
        if (!stopped && fallbackActive) {
          console.error(
            `[OrderBook fallback] hedger depth failed: ${binanceSymbol}`,
            error,
          );
        }
      } finally {
        if (!stopped && fallbackActive) {
          fallbackPollTimer = setTimeout(
            pollHedgerOrderBook,
            HEDGER_ORDER_BOOK_POLL_MS,
          );
        }
      }
    };

    const startFallback = (reason: string) => {
      if (stopped || fallbackActive) return;
      clearFallbackProbe();
      fallbackActive = true;
      console.warn(`[OrderBook fallback] ${reason}: ${binanceSymbol}`);
      void pollHedgerOrderBook();
    };

    fallbackProbeTimer = setTimeout(
      () => {
        if (!sawBinanceDepthUpdate) {
          startFallback("Binance depth stream produced no data");
        }
      },
      BINANCE_DEPTH_FIRST_MESSAGE_TIMEOUT_MS,
    );

    const unsubscribe = binanceWs.subscribe(url, {
      onOpen: () => console.log(`[OrderBook WS] connected: ${binanceSymbol}`),
      onError: (event) => {
        console.error(`[OrderBook WS] error: ${binanceSymbol}`, event);
        startFallback("Binance depth stream error");
      },
      onClose: (event) => {
        console.log(
          `[OrderBook WS] closed: ${binanceSymbol}`,
          event.code,
          event.reason,
        );
        startFallback("Binance depth stream closed");
      },
      onMessage: (data) => {
        sawBinanceDepthUpdate = true;
        clearFallbackProbe();
        stopFallback();
        const msg = data as BinanceDepthMessage;
        const { rawBids, rawAsks } = extractDepthLevels(msg);
        queryClient.setQueryData<OrderBookData>(queryKey, (prev) => {
          if (!prev) return prev;
          return mergeTopDepthUpdate(prev, rawBids, rawAsks);
        });
      },
    });

    return () => {
      stopped = true;
      clearFallbackProbe();
      stopFallback();
      unsubscribe();
    };
  }, [binanceSymbol, queryKey, queryClient, isVisible, futuresPublicWsUrl, venue, multiVenue]);
}
