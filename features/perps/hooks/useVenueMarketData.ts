import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type VenueMark } from "@/features/perps/api/multivenue";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { venueMarketDataQueryOptions } from "./venueMarketDataQuery";

// Raw HTTP snapshots are shared by marks, books and feed discovery. Keeping
// stream deltas separately prevents an in-flight snapshot overwriting a tick.
export function useVenueMarketData<T = VenueMark[]>(
  enabled = true,
  select?: (entries: VenueMark[]) => T,
) {
  const partnerChainKey = useCurrentPartnerChainKey();
  const client = useQueryClient();
  return useQuery({
    ...venueMarketDataQueryOptions(client, partnerChainKey),
    enabled,
    select,
  });
}
