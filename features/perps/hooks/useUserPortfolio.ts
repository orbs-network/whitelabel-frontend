import { useQuery } from "@tanstack/react-query";
import { getHedgerAccounting } from "@/features/perps/api/hedger";
import { getUserPortfolio } from "@/features/perps/api/user";
import { buildHedgerPortfolio } from "@/features/perps/lib/portfolio";
import { usePortfolioAddress } from "./usePortfolioAddress";
import { useIsHedgerAddress } from "./useHedgerAccounting";
import { accountPollInterval } from "../lib/accountPolling";
import { useUserAccount } from "./useUserAccount";
import { useOrderOperationsStore } from "../stores/orderOperationsStore";

export function useUserPortfolio() {
  const address = usePortfolioAddress();
  const { data: account } = useUserAccount();
  const paused = useOrderOperationsStore((state) => state.pendingOrderReplacementCount > 0);
  const { isHedger, isResolved: isHedgerRoleResolved } =
    useIsHedgerAddress(address);

  const query = useQuery({
    queryKey: [isHedger ? "hedgerPortfolio" : "userPortfolio", address],
    queryFn: async ({ signal }) => {
      if (isHedger) {
        return buildHedgerPortfolio(await getHedgerAccounting(signal));
      }
      return getUserPortfolio(address!, signal);
    },
    enabled: !!address && isHedgerRoleResolved,
    refetchInterval: isHedger ? 10_000 : accountPollInterval(account, paused),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: paused ? false : "always",
    retry: 2,
  });

  return {
    ...query,
    isLoading:
      query.isLoading || (Boolean(address) && !isHedgerRoleResolved),
  };
}
