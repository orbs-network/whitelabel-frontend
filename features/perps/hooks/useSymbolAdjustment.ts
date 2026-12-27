import { useMemo } from "react";
import { useMarkets } from "./useMarkets";
import { useUserAccount } from "./useUserAccount";
import { collectUnpricedSymbols, getMarketAdjustment } from "@/features/perps/lib/symbolAdjustment";

/**
 * T-012: display symbols whose live (Binance) price must not be combined with
 * the account's positions — the hedger's `priceUnavailable` for this account
 * plus every market this lane reports with an adjustment in progress.
 */
export function useUnpricedSymbols(): ReadonlySet<string> {
  const { data: userAccount } = useUserAccount();
  const { data: markets } = useMarkets();
  const unpricedSymbols = userAccount?.unpricedSymbols;
  return useMemo(
    () => collectUnpricedSymbols(unpricedSymbols, markets),
    [unpricedSymbols, markets],
  );
}

/** T-016: this lane's contract size adjustment status for symbol. */
export function useMarketAdjustment(symbol: string | undefined) {
  const { data: markets } = useMarkets();
  return useMemo(() => getMarketAdjustment(markets, symbol), [markets, symbol]);
}
