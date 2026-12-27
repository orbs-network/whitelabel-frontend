"use client";

import type { useDerivedSwap } from "@/lib/hooks/use-derived-swap";
import type { Currency } from "@/lib/types";
import { QuoteError, type Token } from "@orbs-network/spot-ui";
import { useMemo } from "react";

export function useSpotToken(currency?: Currency) {
  return useMemo((): Token | undefined => {
    if (!currency) return undefined;

    return {
      address: currency.address,
      decimals: currency.decimals,
      symbol: currency.symbol,
      logoUrl: currency.logoUrl,
    };
  }, [currency]);
}

export function useSpotMarketReferencePrice(swap: ReturnType<typeof useDerivedSwap>) {
  const {
    trade,
    isLoadingTrade,
    noLiquidity,
    quoteError,
    refetchTrade,
  } = swap;

  return useMemo(
    () => ({
      // USD prices are valuation inputs only. A missing or failed quote must
      // leave the SDK form unready rather than inventing an execution rate.
      value: !isLoadingTrade && !quoteError ? trade?.outAmount : undefined,
      isLoading: isLoadingTrade,
      noLiquidity: noLiquidity || (quoteError instanceof QuoteError && quoteError.kind === "no-quote"),
      error: quoteError,
      refetch: refetchTrade,
    }),
    [isLoadingTrade, noLiquidity, quoteError, refetchTrade, trade?.outAmount],
  );
}
