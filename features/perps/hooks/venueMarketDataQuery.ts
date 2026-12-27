import { API_URL } from "@/features/perps/config/constants";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { getMultiVenueMarketData, type VenueMark } from "@/features/perps/api/multivenue";

const keyFor = (entry: VenueMark) => `${entry.market.venue}:${entry.market.symbol}`;
const usable = (entry: VenueMark) => entry.status !== "unavailable" &&
  Number.isFinite(Number(entry.markPrice)) && Number(entry.markPrice) > 0 &&
  Number.isFinite(entry.updatedAt) && entry.updatedAt > 0;

// Keep last observations in React Query itself. Never advance their timestamps
// or carry them into a different native instrument or partner-chain query.
export function retainVenueObservations(previous: VenueMark[] = [], incoming: VenueMark[]) {
  const old = new Map(previous.map((entry) => [keyFor(entry), entry]));
  const seen = new Set(incoming.map(keyFor));
  return [
    ...incoming.map((entry) => {
      const cached = old.get(keyFor(entry));
      return !usable(entry) && cached && usable(cached) && cached.market.venueSymbol === entry.market.venueSymbol &&
        cached.streamNetwork === entry.streamNetwork && cached.markStreamNetwork === entry.markStreamNetwork
        ? { ...cached, status: "stale" as const } : entry;
    }),
    ...previous.filter((entry) => !seen.has(keyFor(entry)) && usable(entry))
      .map((entry) => ({ ...entry, status: "stale" as const })),
  ];
}

export function venueMarketDataQueryOptions(client: QueryClient, partnerChainKey: string) {
  const queryKey = ["venueMarketData", partnerChainKey, API_URL] as const;
  return queryOptions({
    queryKey,
    queryFn: async ({ signal }) => {
      const incoming = await getMultiVenueMarketData(signal);
      return retainVenueObservations(client.getQueryData<VenueMark[]>(queryKey), incoming);
    },
    staleTime: 2_000,
    gcTime: 5 * 60_000,
    refetchInterval: 3_000,
    retry: 1,
  });
}
