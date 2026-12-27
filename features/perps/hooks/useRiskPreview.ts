import { useQuery } from "@tanstack/react-query";
import { getRiskPreview } from "@/features/perps/api/user";
import { useActiveAddress } from "./useActiveAddress";
import { getMultiVenueRiskPreview } from "@/features/perps/api/multivenue";
import { useMultiVenueCapabilities } from "./useMultiVenueCapabilities";
import { useAuthSession } from "./useAuthSession";
import { useSupportedChainId } from "./useSupportedChainId";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { signWebSocketAuth } from "@/features/perps/utils/signing";
import type { Venue } from "@/features/perps/types";

const RISK_PREVIEW_POLL_INTERVAL_MS = 30_000;

export function useRiskPreview(symbol: string, enabled: boolean, venue?: Venue | null, accountStateRoot?: string) {
  const address = useActiveAddress();
  const capabilities = useMultiVenueCapabilities(symbol);
  const session = useAuthSession();
  const chainId = useSupportedChainId();
  const lane = useCurrentPartnerChainKey();
  const market = capabilities.markets.find(entry => entry.market.venue === venue && entry.market.symbol === symbol)?.market;
  const canRead = Boolean(address && symbol && enabled && capabilities.isFetched && !capabilities.isError &&
    (!capabilities.enabled || (market && session.sessionKey && chainId)));

  const query = useQuery({
    queryKey: ["riskPreview", lane, address, capabilities.enabled ? "v2" : "v1", symbol,
      market, accountStateRoot, session.sessionPublicKey, session.sessionExpiresAt],
    queryFn: async ({ signal }) => {
      if (!capabilities.enabled) return getRiskPreview(address!, symbol, signal);
      if (!market || !session.sessionKey || !chainId) throw new Error("Authenticated venue preview is unavailable");
      const timestamp = Date.now();
      const signature = await signWebSocketAuth({ sessionKey: session.sessionKey, chainId, user: address!, timestamp: BigInt(timestamp) });
      return getMultiVenueRiskPreview(address!, market, timestamp, signature, signal);
    },
    enabled: canRead,
    refetchInterval: canRead ? RISK_PREVIEW_POLL_INTERVAL_MS : false,
    staleTime: RISK_PREVIEW_POLL_INTERVAL_MS,
    retry: 1,
  });
  return {
    ...query,
    data: canRead && !query.isError ? query.data : undefined,
    isError: query.isError || capabilities.isError,
    error: capabilities.isError ? capabilities.error : query.error,
    isLoading: query.isLoading || (Boolean(address && enabled) && !capabilities.isFetched),
  };
}
