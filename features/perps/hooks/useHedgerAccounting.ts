import { useQuery } from "@tanstack/react-query";
import { getHedgerAccounting } from "@/features/perps/api/hedger";
import { useTeeConfig } from "./useTeeConfig";
import { isSameAddress } from "@/features/perps/utils/address";

export const HEDGER_ACCOUNTING_QUERY_KEY = ["hedgerAccounting"];

export function useIsHedgerAddress(address?: string | null) {
  const { data: teeConfig, isError } = useTeeConfig(!!address);
  const isResolved = !address || !!teeConfig || isError;
  return {
    isHedger: isSameAddress(address, teeConfig?.hedgerAddress),
    isResolved,
  };
}

export function useHedgerAccounting(enabled = true) {
  return useQuery({
    queryKey: HEDGER_ACCOUNTING_QUERY_KEY,
    queryFn: ({ signal }) => getHedgerAccounting(signal),
    enabled,
    refetchInterval: 10_000,
    retry: 2,
  });
}
