import { useQuery } from "@tanstack/react-query";
import { getHedgerAccounting } from "@/features/perps/api/hedger";
import { getUserPortfolio } from "@/features/perps/api/user";
import { buildHedgerPortfolio } from "@/features/perps/lib/portfolio";
import { usePortfolioAddress } from "./usePortfolioAddress";
import { useIsHedgerAddress } from "./useHedgerAccounting";
import { getMultiVenuePortfolio } from "@/features/perps/api/multivenue";
import { useMultiVenueCapabilities } from "./useMultiVenueCapabilities";
import { useAuthSession } from "./useAuthSession";
import { useSupportedChainId } from "./useSupportedChainId";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { signWebSocketAuth } from "@/features/perps/utils/signing";

import { accountPollInterval } from "../lib/accountPolling";
import { useUserAccount } from "./useUserAccount";
import { useOrderOperationsStore } from "../stores/orderOperationsStore";

export function useUserPortfolio() {
  const address = usePortfolioAddress();
  const { data: account } = useUserAccount();
  const paused = useOrderOperationsStore(state => state.pendingOrderReplacementCount > 0);
  const { isHedger, isResolved: isHedgerRoleResolved } =
    useIsHedgerAddress(address);
  const capabilities = useMultiVenueCapabilities(undefined, undefined, !!address);
  const session = useAuthSession(address);
  const chainId = useSupportedChainId();
  const lane = useCurrentPartnerChainKey();
  const multiVenue = !isHedger && capabilities.enabled;
  const unavailable = !isHedger && capabilities.isError
    ? capabilities.error ?? new Error("Account capabilities are unavailable")
    : multiVenue && isHedgerRoleResolved && !session.sessionKey
      ? new Error("Sign in to view your multi-venue portfolio")
      : null;
  const canRead = Boolean(address && isHedgerRoleResolved && (isHedger || (capabilities.isFetched && !unavailable &&
    (!multiVenue || (session.sessionKey && chainId)))));

  const query = useQuery({
    queryKey: [isHedger ? "hedgerPortfolio" : "userPortfolio", lane, address, multiVenue ? "v2" : "v1",
      session.sessionPublicKey, session.sessionExpiresAt],
    queryFn: async ({ signal }) => {
      if (!canRead || !address) throw new Error("Portfolio is unavailable");
      if (isHedger) {
        return buildHedgerPortfolio(await getHedgerAccounting(signal));
      }
      if (multiVenue) {
        if (!session.sessionKey || !chainId) throw new Error("Authenticated portfolio is unavailable");
        const timestamp = Date.now();
        const signature = await signWebSocketAuth({ sessionKey: session.sessionKey, chainId, user: address, timestamp: BigInt(timestamp) });
        return getMultiVenuePortfolio(address, timestamp, signature, signal);
      }
      return getUserPortfolio(address, signal);
    },
    enabled: canRead,
    refetchInterval: !canRead ? false : isHedger ? 10_000 : accountPollInterval(account, paused),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: paused ? false : "always",
    retry: 2,
  });

  return {
    ...query,
    data: canRead && !query.isError ? query.data : undefined,
    isError: query.isError || Boolean(unavailable),
    error: unavailable ?? query.error,
    isLoading:
      query.isLoading || (Boolean(address) && (!isHedgerRoleResolved || (!isHedger && !capabilities.isFetched) ||
        (multiVenue && Boolean(session.sessionKey) && !chainId))),
  };
}
