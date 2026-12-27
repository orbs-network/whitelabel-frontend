import { queryOptions, skipToken, type QueryClient } from "@tanstack/react-query";
import { getVenueMarketDetails, type VenueMarketDetails } from "@/features/perps/api/multivenue";
import type { MarketID } from "@/features/perps/types";

export const MARKET_DETAILS_MAX_AGE_MS = 30_000;
export const MARKET_DETAILS_REFRESH_MS = 15_000;
const MAX_CONCURRENT_DETAILS = 3;

type PendingDetailsRead = {
  market: MarketID;
  signal: AbortSignal;
  started: boolean;
  resolve: (details: VenueMarketDetails) => void;
  reject: (error: unknown) => void;
  abort: () => void;
};

function createDetailsReader() {
  let active = 0;
  const pending: PendingDetailsRead[] = [];
  const aborted = () => new DOMException("Market details read cancelled", "AbortError");

  function drain() {
    while (active < MAX_CONCURRENT_DETAILS && pending.length > 0) {
      const read = pending.shift()!;
      if (read.signal.aborted) {
        read.signal.removeEventListener("abort", read.abort);
        read.reject(aborted());
        continue;
      }
      read.started = true;
      active += 1;
      void Promise.resolve().then(() => {
        if (read.signal.aborted) throw aborted();
        return getVenueMarketDetails(read.market, read.signal);
      }).then(read.resolve, read.reject).finally(() => {
        active -= 1;
        read.signal.removeEventListener("abort", read.abort);
        drain();
      });
    }
  }

  return (market: MarketID, signal: AbortSignal): Promise<VenueMarketDetails> => new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(aborted());
      return;
    }
    const read: PendingDetailsRead = {
      market, signal, resolve, reject, started: false,
      abort: () => {
        if (read.started) return;
        const index = pending.indexOf(read);
        if (index !== -1) pending.splice(index, 1);
        reject(aborted());
      },
    };
    signal.addEventListener("abort", read.abort, { once: true });
    pending.push(read);
    drain();
  });
}

// Viewport readers share both query results and the request budget.
const readers = new WeakMap<QueryClient, ReturnType<typeof createDetailsReader>>();

export function marketDetailsQueryOptions(client: QueryClient, partnerChainKey: string, market?: MarketID) {
  let read = readers.get(client);
  if (!read) {
    read = createDetailsReader();
    readers.set(client, read);
  }
  const reader = read;
  return queryOptions({
    queryKey: ["venueMarketDetails", partnerChainKey, market?.venue, market?.symbol, market?.venueSymbol],
    queryFn: market ? ({ signal }) => reader(market, signal) : skipToken,
    staleTime: MARKET_DETAILS_REFRESH_MS,
    gcTime: 60_000,
    refetchInterval: MARKET_DETAILS_REFRESH_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    retryOnMount: false,
  });
}
