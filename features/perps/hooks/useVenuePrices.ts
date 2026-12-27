import { useTeeConfig } from "./useTeeConfig";
import { useCallback, useEffect, useState } from "react";
import { usePriceQuery as useBinancePrices } from "./useBinancePrices";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { type VenueMark } from "@/features/perps/api/multivenue";
import { useVenueMarketData } from "./useVenueMarketData";
import { useVenuePriceStream } from "./useVenuePriceStream";
import { type VenueStreamPrice, type VenueStreamPrices, VENUE_PRICE_DISPLAY_MAX_AGE_MS, freshVenueObservation, mergeVenuePriceSnapshot, venuePriceKey } from "@/features/perps/lib/venuePriceStream";
import { resolvePositionPrice } from "@/features/perps/lib/margin";
import { normalizeSymbol } from "@/features/perps/lib/utils";
import type { PriceData, Venue } from "@/features/perps/types";

export interface PriceMarket {
  symbol: string;
  venue?: Venue | null;
}

// Display freshness only; backend/TEE admission keeps its own stricter policy.
export { VENUE_PRICE_DISPLAY_MAX_AGE_MS } from "@/features/perps/lib/venuePriceStream";

export function venueMarksToPrices(
  entries: VenueMark[],
): Record<string, PriceData> {
  const prices: Record<string, PriceData> = {};
  const optionalNumber = (value?: string) => {
    if (value === undefined || value.trim() === "") return undefined;
    const result = Number(value);
    return Number.isFinite(result) ? result : undefined;
  };
  const optionalPositiveNumber = (value?: string) => {
    const result = optionalNumber(value);
    return result !== undefined && result > 0 ? result : undefined;
  };
  for (const entry of entries) {
    const { market, markPrice, updatedAt, status } = entry;
    if (status === "unavailable") continue;
    const mark = Number(markPrice);
    if (!Number.isFinite(mark) || mark <= 0) continue;
    const lastPrice = optionalPositiveNumber(entry.price);
    const openInterest = optionalNumber(entry.openInterest);
    const openInterestNotional = openInterest !== undefined && openInterest >= 0
      ? openInterest * mark
      : undefined;
    const high = optionalPositiveNumber(entry.highPrice24h);
    const low = optionalPositiveNumber(entry.lowPrice24h);
    const validRange = high === undefined || low === undefined || high >= low;
    prices[`${market.venue}:${market.symbol}`] = {
      // A stale entry is the venue's last good mark during that venue's outage.
      isStale: status === "stale" || !freshVenueObservation(updatedAt),
      expiresAt: updatedAt + VENUE_PRICE_DISPLAY_MAX_AGE_MS,
      symbol: market.symbol,
      price: lastPrice ?? mark,
      markPrice: mark,
      markOnly: true,
      venueStatistics: {
        venueSymbol: market.venueSymbol,
        lastPrice,
        oraclePrice: optionalPositiveNumber(entry.oraclePrice),
        priceChangePercent: optionalNumber(entry.priceChangePercent),
        quoteVolume24h: optionalNumber(entry.quoteVolume24h),
        openInterestNotional: Number.isFinite(openInterestNotional) ? openInterestNotional : undefined,
        high24h: validRange ? high : undefined,
        low24h: validRange ? low : undefined,
      },
      fundingRate: optionalNumber(entry.fundingRate),
      fundingIntervalHours: Number.isFinite(entry.fundingIntervalHours) && entry.fundingIntervalHours! > 0
        ? entry.fundingIntervalHours
        : undefined,
      nextFundingTime: Number.isSafeInteger(entry.nextFundingTime) && entry.nextFundingTime! > 0
        ? entry.nextFundingTime
        : undefined,
      priceChangePercent: optionalNumber(entry.priceChangePercent) ?? 0,
      high24h: optionalNumber(entry.highPrice24h) ?? 0,
      low24h: optionalNumber(entry.lowPrice24h) ?? 0,
      volume24h: optionalNumber(entry.quoteVolume24h) ?? 0,
      lastUpdated: updatedAt,
    };
  }
  return prices;
}

const EMPTY_MARKS: VenueMark[] = [];
const EMPTY_PRICES: Record<string, PriceData> = {};
const allPrices = (prices: Record<string, PriceData>) => prices;
const convertedEntries = new WeakMap<VenueMark, {
  tick: VenueStreamPrice | undefined;
  failed: boolean;
  validUntil: number;
  price: PriceData | undefined;
}>();
const convertedPrices = new WeakMap<VenueMark[], {
  stream: VenueStreamPrices;
  failed: boolean;
  validUntil: number;
  prices: Record<string, PriceData>;
  isError: boolean;
}>();

function getConvertedPrices(snapshots: VenueMark[], stream: VenueStreamPrices, failed: boolean) {
  const now = Date.now();
  const cached = convertedPrices.get(snapshots);
  if (cached?.stream === stream && cached.failed === failed && now < cached.validUntil) return cached;
  const prices: Record<string, PriceData> = {};
  let validUntil = Infinity;
  let missingPrice = false;
  for (const source of snapshots) {
    const key = venuePriceKey(source);
    const tick = stream[key];
    let entry = convertedEntries.get(source);
    if (!entry || entry.tick !== tick || entry.failed !== failed || now >= entry.validUntil) {
      const merged = mergeVenuePriceSnapshot(source, tick, failed, now);
      const expiryTimes = [source.updatedAt, tick?.mark?.at, tick?.ticker?.at, tick?.funding?.at]
        .flatMap((at) => at !== undefined && at + VENUE_PRICE_DISPLAY_MAX_AGE_MS > now
          ? [at + VENUE_PRICE_DISPLAY_MAX_AGE_MS] : []);
      if (merged.nextFundingTime !== undefined && merged.nextFundingTime > now) expiryTimes.push(merged.nextFundingTime);
      entry = {tick, failed, validUntil: Math.min(...expiryTimes), price: venueMarksToPrices([merged])[key]};
      convertedEntries.set(source, entry);
    }
    validUntil = Math.min(validUntil, entry.validUntil);
    if (entry.price) prices[key] = entry.price;
    if (!entry.price || entry.price.isStale) missingPrice = true;
  }
  const result = {stream, failed, validUntil, prices, isError: failed && missingPrice};
  convertedPrices.set(snapshots, result);
  return result;
}

function useVenuePriceSelection<T>(select: (prices: Record<string, PriceData>) => T) {
  const [clock, setClock] = useState(0);
  const { data: config, isLoading: configLoading } = useTeeConfig();
  const needsVenuePrices = !!config?.multiVenue;
  const legacy = useBinancePrices(select, !!config && !needsVenuePrices);
  const venue = useVenueMarketData(needsVenuePrices);
  const selectStream = useCallback((stream: VenueStreamPrices) => {
    // Re-evaluate the selector when its observation lifetime expires.
    void clock;
    const converted = getConvertedPrices(venue.data ?? EMPTY_MARKS, stream, venue.isError);
    return {price: select(converted.prices), isError: converted.isError, validUntil: converted.validUntil};
  }, [venue.data, venue.isError, select, clock]);
  const stream = useVenuePriceStream(needsVenuePrices ? venue.data : undefined, selectStream);
  useEffect(() => {
    if (!needsVenuePrices || !Number.isFinite(stream.validUntil)) return;
    const timer = setTimeout(() => setClock((value) => value + 1), Math.max(0, stream.validUntil - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [needsVenuePrices, stream.validUntil]);
  return {
    data: needsVenuePrices ? stream.price : legacy.data ?? select(EMPTY_PRICES),
    isLoading: configLoading || (!needsVenuePrices && legacy.isLoading) || (needsVenuePrices && venue.isLoading),
    isError: (!needsVenuePrices && legacy.isError) || (needsVenuePrices && stream.isError),
  };
}

export function useVenuePrices() {
  return useVenuePriceSelection(allPrices);
}

export function useVenuePrice(symbol?: string, venue?: Venue | null) {
  const key = symbol ? venue ? `${venue}:${symbol}` : normalizeSymbol(symbol) : undefined;
  const select = useCallback((prices: Record<string, PriceData>) => key ? prices[key] : undefined, [key]);
  return useVenuePriceSelection(select).data;
}

// Every key a price lookup for these markets may read (resolvePositionPrice,
// order sizing): the venue key for a venue market, otherwise the symbol with
// and without its USDT suffix.
export function priceKeysFor(markets: readonly PriceMarket[]): string[] {
  const keys = new Set<string>();
  for (const { symbol, venue } of markets) {
    if (!symbol) continue;
    if (venue) { keys.add(`${venue}:${symbol}`); continue; }
    for (const name of new Set([symbol, normalizeSymbol(symbol)])) {
      const base = name.endsWith("USDT") ? name.slice(0, -4) : name;
      keys.add(name); keys.add(base); keys.add(`${base}USDT`);
    }
  }
  return [...keys].sort();
}

const EMPTY_SELECTION: Record<string, PriceData> = {};

// Prices for these markets only. The query keeps the previous object while
// none of them changes, so readers do not re-render on other markets' ticks.
export function useVenuePricesFor(markets: readonly PriceMarket[]) {
  const signature = priceKeysFor(markets).join("\n");
  const select = useCallback((prices: Record<string, PriceData>) => {
    if (!signature) return EMPTY_SELECTION;
    const picked: Record<string, PriceData> = {};
    for (const key of signature.split("\n")) if (prices[key]) picked[key] = prices[key];
    return picked;
  }, [signature]);
  return useVenuePriceSelection(select);
}

// A derived value of the price map; readers re-render only when it changes.
export function useVenuePriceSelector<T>(select: (prices: Record<string, PriceData>) => T) {
  return useVenuePriceSelection(select);
}

export function useSelectedMarketPrice(symbol?: string) {
  const venue = useOrderFormStore((state) => state.venue);
  const {data:config} = useTeeConfig();
  return useVenuePrice(config?.multiVenue && !venue ? undefined : symbol, venue);
}

export function hasAllMarketPrices(
  markets: readonly PriceMarket[],
  prices: Record<string, PriceData>,
) {
  return markets.every(
    (m) => resolvePositionPrice(prices, m.symbol, m.venue ?? undefined) !== undefined,
  );
}
