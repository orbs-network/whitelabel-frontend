import { useEffect, useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { getVenueDepthSnapshot } from "@/features/perps/api/multivenue";
import { useCurrentPartnerChainKey } from "@/features/perps/hooks/useCurrentPartnerChain";
import type { OrderSide, Venue } from "@/features/perps/types";
import type { VenueComparisonMarket } from "./venueComparisonMarkets";
import { getVenueExecutionSavings, type VenueBookSnapshot, type VenueExecutionSavings } from "./venueExecutionSavings";
import { initialSavingsStreak, observeSavingsWinner, SAVINGS_CONFIRMATIONS } from "./venueSavingsStability";

// Books use the endpoint's default depth (20 levels per side), the same request
// as the order book, so the backend's one-second response cache serves both.
// Hyperliquid's book has only 20 levels anyway. Orders a visible book cannot
// fill are not compared.
export const SAVINGS_REFRESH_MS = 3_000;
export const SAVINGS_MAX_AGE_MS = 10_000;

export function quoteOf(market: VenueComparisonMarket) {
  return market.venue === "HYPERLIQUID" ? "USDC" : market.quoteAsset;
}

export function useVenueExecutionSavings({ markets: allMarkets, enabled, currentVenue, side, quantity, orderKey, feeRateBps }: {
  markets: readonly VenueComparisonMarket[];
  enabled: boolean;
  currentVenue: Venue | null;
  side: OrderSide;
  quantity: string;
  // What the user entered (size, unit, slider). The derived quantity follows
  // the live price, so it must not restart the confirmation on every tick.
  orderKey: string;
  feeRateBps: number | undefined;
}) {
  const lane = useCurrentPartnerChainKey();
  const [clock, setClock] = useState(() => Date.now());
  // A close-only venue is never recommended: the user could not open there.
  const markets = useMemo(
    () => allMarkets.filter((market) => market.venue === currentVenue || market.openEnabled !== false),
    [allMarkets, currentVenue],
  );
  const active = enabled && markets.length >= 2 && markets.some((market) => market.venue === currentVenue);
  const results = useQueries({
    queries: markets.map((market) => ({
      queryKey: ["venue-savings-depth", lane, market.venue, market.symbol, market.venueSymbol],
      queryFn: ({ signal }: { signal: AbortSignal }) => getVenueDepthSnapshot(
        { venue: market.venue, symbol: market.symbol, venueSymbol: market.venueSymbol }, signal),
      enabled: active,
      refetchInterval: SAVINGS_REFRESH_MS,
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: false,
      staleTime: SAVINGS_REFRESH_MS,
      gcTime: 30_000,
      retry: false,
    })),
  });

  // Errors discard the last book: a saving is never computed from a failed read.
  const books: VenueBookSnapshot[] = results.flatMap((result, index) => {
    const market = markets[index];
    const at = result.data?.timestamp;
    return active && result.data && !result.isError && at !== undefined && at <= Math.max(clock, result.dataUpdatedAt) + 1_000 && Math.max(clock, result.dataUpdatedAt) - at < SAVINGS_MAX_AGE_MS ? [{ venue: market.venue, quote: quoteOf(market), ...result.data }] : [];
  });
  const expiry = Math.min(...books.map((book) => book.timestamp + SAVINGS_MAX_AGE_MS));
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.max(0, expiry - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [expiry, clock]);
  const sample = books.length === markets.length ? books.map((book) => `${book.venue}@${book.timestamp}`).join("|") : null;
  const estimate: VenueExecutionSavings = useMemo(
    () => sample === null ? { status: "unavailable" } : getVenueExecutionSavings({ currentVenue, side, quantity, feeRateBps, books }),
    // `sample` captures the books' identity and timestamps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sample, currentVenue, side, quantity, feeRateBps],
  );

  // The amount always uses the latest quantity; a different winner or no saving
  // on the current sample hides it immediately (see `confirmed`).
  const intent = JSON.stringify([lane, currentVenue, side, orderKey, feeRateBps, active]);
  const observed = estimate.status === "unavailable" ? null : sample;
  const winner = estimate.status === "savings" ? estimate.venue : null;
  const [streak, setStreak] = useState(() => initialSavingsStreak(intent));
  const next = observeSavingsWinner(streak, intent, observed, winner);
  if (next !== streak) setStreak(next);

  const confirmed = estimate.status === "savings" && next.winner === estimate.venue && next.count >= SAVINGS_CONFIRMATIONS;
  return {
    savings: confirmed ? estimate : null,
    isLoading: active && results.some((result) => result.isLoading),
  };
}
