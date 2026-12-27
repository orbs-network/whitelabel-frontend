import { useMemo } from "react";
import { useVenuePricesFor, hasAllMarketPrices } from "@/features/perps/hooks/useVenuePrices";
import { useUserAccount } from "@/features/perps/hooks/useUserAccount";
import {
  calculateAvailableBalance,
  calculateMarginBalance,
  calculateMarginRatio,
  calculateTotalMaintenanceMargin,
  calculateTotalInitialMargin,
  calculateTotalNetUnrealizedPnL,
  calculateTotalUnrealizedPnL,
  DEFAULT_TRADING_FEE_RATE_BPS,
  resolveFeeRateBps,
} from "@/features/perps/lib/margin";
import { useTeeConfig } from "./useTeeConfig";

import { useUnpricedSymbols } from "./useSymbolAdjustment";
import { isSymbolUnpriced, withoutUnpricedPrices } from "@/features/perps/lib/symbolAdjustment";

const EMPTY_PRICES = {};

export function useLiveAccountRisk() {
  const { data: userAccount, isLoading: isUserAccountLoading } = useUserAccount();
  const priceSymbols = useMemo(
    () => [
      ...(userAccount?.positions ?? []),
      ...(userAccount?.orders ?? []),
    ],
    [userAccount?.positions, userAccount?.orders],
  );
  const { data: livePrices = EMPTY_PRICES } = useVenuePricesFor(priceSymbols);
  const { data: teeConfig } = useTeeConfig();
  const unpriced = useUnpricedSymbols();

  return useMemo(() => {
    // T-012: a market without a usable price (stale feed, or a contract size
    // adjustment in progress: post-split Binance price against pre-split
    // quantities) is dropped from the live prices, and the price-dependent
    // account figures are flagged unavailable instead of computed without it.
    const account = userAccount;
    const prices = withoutUnpricedPrices(livePrices, unpriced);
    const unpricedSymbols = [...new Set(
      priceSymbols
        .map((entry) => entry.symbol)
        .filter((symbol) => isSymbolUnpriced(unpriced, symbol)),
    )];
    const isPriceUnavailable = unpricedSymbols.length > 0 || !hasAllMarketPrices(priceSymbols, prices);
    const balance = account?.accountSummary?.balance ?? 0n;
    const positions = account?.positions ?? [];
    const orders = account?.orders ?? [];
    const leveragePreferences = account?.leveragePreferences ?? {};
    // These values are price-sensitive, so calculate them in the browser from
    // static account state plus live mark prices instead of waiting for polling.
    const pricesComplete = !isPriceUnavailable;
    const summary = account?.accountSummary;
    const unrealizedPnL = pricesComplete ? calculateTotalUnrealizedPnL(positions, prices) : summary?.unrealizedPnL ?? 0n;
    const feeRateBps = resolveFeeRateBps(teeConfig, account?.feeTier ?? 0);
    const displayFeeRateBps = feeRateBps ?? DEFAULT_TRADING_FEE_RATE_BPS;
    const netUnrealizedPnL = pricesComplete ? calculateTotalNetUnrealizedPnL(
      positions,
      prices,
      displayFeeRateBps,
    ) : unrealizedPnL;
    const hasFeeRateBps = feeRateBps !== undefined;

    // Used margin is total initial margin: open-position IM plus pending-order
    // Order IM, where Order IM includes worst-case exposure, open loss, and
    // pending fees. This keeps the account summary live when prices move.
    const marginUsed = hasFeeRateBps && pricesComplete
      ? calculateTotalInitialMargin(
          positions,
          orders,
          prices,
          leveragePreferences,
          teeConfig,
          feeRateBps,
        )
      : account?.accountSummary?.marginUsed ?? 0n;
    const maintenanceMargin = pricesComplete ? calculateTotalMaintenanceMargin(positions, prices) : summary?.maintenanceMargin ?? 0n;
    const marginBalance = pricesComplete ? calculateMarginBalance(balance, unrealizedPnL) : summary?.marginBalance ?? balance + unrealizedPnL;
    // With a market unpriced, the TEE's own answer (or 0 when the hedger had
    // none) is used, never a figure computed without that market.
    const availableBalance = hasFeeRateBps && pricesComplete
      ? calculateAvailableBalance(
          balance,
          unrealizedPnL,
          marginUsed,
        )
      : account?.accountSummary?.availableBalance ?? 0n;
    const marginRatio = calculateMarginRatio(maintenanceMargin, marginBalance);

    return {
      availableBalance,
      balance,
      marginBalance,
      marginRatio,
      marginUsed,
      maintenanceMargin,
      netUnrealizedPnL,
      unrealizedPnL,
      feeRateBps,
      hasFeeRateBps,
      isPriceUnavailable,
      unpricedSymbols,
      priceUnavailableMessage: userAccount?.priceUnavailableMessage || (unpricedSymbols.length ? undefined : "Latest mark price unavailable"),
      isLoading: isUserAccountLoading,
    };
  }, [livePrices, unpriced, priceSymbols, userAccount, teeConfig, isUserAccountLoading]);
}
