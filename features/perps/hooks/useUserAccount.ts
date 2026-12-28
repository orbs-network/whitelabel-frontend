import { resolveVenueMarket, resolveVenueUserRisk } from "@/features/perps/utils/venueMarkets";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getUser } from "../api/user";
import {
  getMultiVenueUser,
  normalizeMultiVenueUserView,
} from "../api/multivenue";
import {
  getDisplaySymbol,
  parseAccountSummary,
  parseOrderResponse,
  parsePositionResponse,
} from "@/features/perps/lib/utils";
import { DEFAULT_POSITION_LEVERAGE } from "@/features/perps/lib/margin";
import { useTeeConfig } from "./useTeeConfig";
import { usePortfolioAddress } from "./usePortfolioAddress";
import { useOrderOperationsStore } from "@/features/perps/stores/orderOperationsStore";
import { useIsHedgerAddress } from "./useHedgerAccounting";
import { useMultiVenueCapabilities } from "./useMultiVenueCapabilities";
import { useAuthSession } from "./useAuthSession";
import { useSupportedChainId } from "./useSupportedChainId";
import { signWebSocketAuth } from "@/features/perps/utils/signing";


import { accountPollInterval } from "../lib/accountPolling";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";

export function useUserAccount({ freshOnMount = false } = {}) {
  const address = usePortfolioAddress();
  const { isHedger, isResolved: isHedgerRoleResolved } =
    useIsHedgerAddress(address);
  const pausePolling = useOrderOperationsStore(
    (state) => state.pendingOrderReplacementCount > 0,
  );
  const capabilities = useMultiVenueCapabilities();
  const multiVenueEnabled = capabilities.enabled;
  // A 404 from /capabilities is the legacy-backend signal and resolves to
  // enabled=false with no error. Any other failure leaves venue support
  // unknown, and reading the legacy account would hand back positions and
  // orders with no venue -- which silently routes closes and cancels to v1.
  // Fail closed instead, the same way order submission already does.
  const capabilitiesFailed = capabilities.isError;
  const { sessionKey, sessionPublicKey } = useAuthSession(address);
  const lane = useCurrentPartnerChainKey();
  const chainId = useSupportedChainId();

  const query = useQuery({
    queryKey: ["userData", address, lane, multiVenueEnabled ? "v2" : "v1", multiVenueEnabled ? sessionPublicKey : null],
    queryFn: async ({ signal }) => {
      // Manual account refreshes can run even when the query is disabled.
      if (!address || capabilitiesFailed || !capabilities.isFetched) {
        throw new Error("Account capabilities are unavailable");
      }
      let user;
      let stateRoot: string | undefined;
      if (multiVenueEnabled) {
        if (!sessionKey || !chainId) throw new Error("Sign in required");
        const timestamp = Date.now();
        const signature = await signWebSocketAuth({
          sessionKey,
          chainId,
          user: address,
          timestamp: BigInt(timestamp),
        });
        const view = await getMultiVenueUser(address, timestamp, signature, signal);
        user = normalizeMultiVenueUserView(view);
        stateRoot = view.stateRoot;
      } else {
        user = await getUser(address, signal);
      }
      const accountSummary = parseAccountSummary(user);

      return {
        stateRoot,
        positions: user.positions.map(parsePositionResponse),
        orders: user.pendingOrders.map(parseOrderResponse),
        pendingWithdrawals: accountSummary.pendingWithdrawals,
        accountSummary: accountSummary,
        feeTier: user.user.feeTier ?? 0,
        leveragePreferences: user.leveragePreferences || {},
        hasNoBalance: accountSummary.balance === 0n,
        // T-012: markets without a usable price for this account (stale
        // feed or a contract size adjustment in progress on this lane).
        unpricedSymbols: user.priceUnavailable?.symbols ?? [],
        adjustingSymbols: user.priceUnavailable?.adjustingSymbols ?? [],
        priceUnavailableMessage: user.priceUnavailable?.message,
      };
    },
    enabled:
      !!address &&
      isHedgerRoleResolved &&
      !isHedger &&
      capabilities.isFetched &&
      !capabilitiesFailed &&
      (!multiVenueEnabled || (!!sessionKey && !!chainId)),
    refetchInterval: ({ state }) => accountPollInterval(state.data, pausePolling),
    refetchIntervalInBackground: false,
    ...(freshOnMount && { staleTime: 0 }),
    refetchOnMount: !pausePolling,
    refetchOnReconnect: !pausePolling,
    refetchOnWindowFocus: pausePolling ? false : "always",
    retry: 2,
  });

  return {
    ...query,
    data: capabilitiesFailed || !capabilities.isFetched || (multiVenueEnabled && !sessionKey) ? undefined : query.data,
    multiVenueEnabled,
    isError: query.isError || capabilitiesFailed,
    error: capabilitiesFailed ? capabilities.error : query.error,
    isLoading:
      (query.isLoading || capabilities.isLoading || (Boolean(address) && !isHedgerRoleResolved)),
  };
}

// Venue defaults and preferences are independent; canonical defaults apply only to v1.
export const useAccountSymbolLeverage = (symbol: string, venue?: string | null) => {
  const { data, isLoading: isUserLoading } = useUserAccount();
  const { data: teeConfig, isLoading: isTeeLoading } = useTeeConfig();
  const isLoading = isUserLoading || isTeeLoading;
  const leverage = useMemo(() => {
    if (venue) {
      if (venue !== "BINANCE" && venue !== "HYPERLIQUID") return 0;
      const market = resolveVenueMarket(teeConfig, symbol, venue)?.market;
      const risk = market ? resolveVenueUserRisk(teeConfig, market) : undefined;
      if (!risk) return 0;
      return data?.leveragePreferences?.[`${venue}:${symbol}`] || risk.defaultLeverage;
    }
    const base = getDisplaySymbol(symbol);
    const prefEntry = Object.entries(data?.leveragePreferences ?? {}).find(
      ([key]) =>
        venue
          ? key === `${venue}:${symbol}`
          : getDisplaySymbol(key) === base,
    );
    const configEntry = Object.entries(teeConfig?.symbolConfigs ?? {}).find(
      ([key]) => getDisplaySymbol(key) === base,
    );
    return (
      prefEntry?.[1] ||
      configEntry?.[1]?.defaultLeverage ||
      DEFAULT_POSITION_LEVERAGE
    );
  }, [data, teeConfig, symbol, venue]);
  return { leverage, isLoading };
};
