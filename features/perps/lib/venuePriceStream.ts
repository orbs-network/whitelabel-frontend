import type { VenueMark } from "@/features/perps/api/multivenue";
import type { HyperliquidAssetContext } from "./hyperliquid/stream";

export const VENUE_PRICE_DISPLAY_MAX_AGE_MS = 10_000;

type Fields = Partial<Omit<VenueMark, "market" | "streamNetwork" | "markStreamNetwork" | "status" | "updatedAt">>;
export type VenuePriceTick = { kind: "mark" | "ticker" | "funding"; at: number; fields: Fields };
export type VenueStreamPrice = {
  market: VenueMark["market"];
  network: VenueMark["streamNetwork"];
  markNetwork: VenueMark["markStreamNetwork"];
  mark?: VenuePriceTick;
  ticker?: VenuePriceTick;
  funding?: VenuePriceTick;
  rejectedFundingPeriod?: {hours: number; at: number};
};
export type VenueStreamPrices = Record<string, VenueStreamPrice>;

// Every observer gets the same decoded array from the shared socket manager.
// Index it once, then a single-market observer does a single symbol lookup.
const binanceBatches = new WeakMap<object, Map<string, unknown>>();
export function indexBinanceMessages(message: unknown): Map<string, unknown> | undefined {
  if (!Array.isArray(message)) return undefined;
  let indexed = binanceBatches.get(message);
  if (!indexed) {
    indexed = new Map();
    for (const value of message) {
      if (value && typeof value.s === "string") indexed.set(value.s, value);
    }
    binanceBatches.set(message, indexed);
  }
  return indexed;
}

export const venuePriceKey = (mark: Pick<VenueMark, "market">) => `${mark.market.venue}:${mark.market.symbol}`;
export function freshVenueObservation(at: number, now = Date.now(), maxAgeMs = VENUE_PRICE_DISPLAY_MAX_AGE_MS) {
  return Number.isSafeInteger(at) && at > 0 && at <= now + 1_000 && now - at < maxAgeMs;
}

function decimal(value: unknown, positive = false): string | undefined {
  if (typeof value !== "string" || !/^-?\d+(\.\d+)?$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && (!positive || number > 0) ? value : undefined;
}
const nonnegative = (value: unknown) => {
  const parsed = decimal(value);
  return parsed !== undefined && Number(parsed) >= 0 ? parsed : undefined;
};

export function binanceVenueTick(data: unknown, source: VenueMark, now = Date.now()): VenuePriceTick | undefined {
  if (!data || typeof data !== "object" || source.market.venue !== "BINANCE") return undefined;
  const msg = data as Record<string, unknown>;
  if (msg.s !== source.market.venueSymbol || typeof msg.E !== "number" || !freshVenueObservation(msg.E, now)) return undefined;
  if (msg.e === "markPriceUpdate") {
    const markPrice = decimal(msg.p, true);
    if (!markPrice) return undefined;
    return {kind: "mark", at: msg.E, fields: {markPrice}};
  }
  if (msg.e === "24hrTicker") {
    const price = decimal(msg.c, true);
    if (!price) return undefined;
    return {kind: "ticker", at: msg.E, fields: {
      price, priceChangePercent: decimal(msg.P), highPrice24h: decimal(msg.h, true),
      lowPrice24h: decimal(msg.l, true), volume24h: nonnegative(msg.v), quoteVolume24h: nonnegative(msg.q),
    }};
  }
}

// Funding and index statistics follow the native trading feed, independently
// of a deployment that intentionally uses another network's risk mark.
export function binanceVenueFundingTick(data: unknown, source: VenueMark, now = Date.now()): VenuePriceTick | undefined {
  const mark = binanceVenueTick(data, source, now);
  if (mark?.kind !== "mark") return undefined;
  const msg = data as Record<string, unknown>;
  return {kind: "funding", at: mark.at, fields: {oraclePrice: decimal(msg.i, true), fundingRate: decimal(msg.r),
    nextFundingTime: typeof msg.T === "number" && Number.isSafeInteger(msg.T) && msg.T > 0 ? msg.T : undefined,
  }};
}

// activeAssetCtx has no exchange timestamp. Record its actual socket receipt
// once, never when reading the cache or rendering a retained value.
export function hyperliquidVenueTick(data: HyperliquidAssetContext, source: VenueMark, observedAt: number): VenuePriceTick | undefined {
  if (source.market.venue !== "HYPERLIQUID" || !data || data.coin !== source.market.venueSymbol || !data.ctx || !freshVenueObservation(observedAt)) return undefined;
  const markPrice = decimal(data.ctx.markPx, true);
  if (!markPrice) return undefined;
  return {kind: "mark", at: observedAt, fields: {markPrice}};
}

export function hyperliquidVenueTickerTick(data: HyperliquidAssetContext, source: VenueMark, observedAt: number): VenuePriceTick | undefined {
  const mark = hyperliquidVenueTick(data, source, observedAt);
  if (!mark) return undefined;
  const prevDayPrice = decimal(data.ctx.prevDayPx, true);
  return {kind: "ticker", at: observedAt, fields: {
    oraclePrice: decimal(data.ctx.oraclePx, true), fundingRate: decimal(data.ctx.funding),
    openInterest: nonnegative(data.ctx.openInterest), quoteVolume24h: nonnegative(data.ctx.dayNtlVlm), prevDayPrice,
    priceChangePercent: prevDayPrice ? String((Number(mark.fields.markPrice) / Number(prevDayPrice) - 1) * 100) : undefined,
  }};
}

function sameSource(cached: VenueStreamPrice, source: VenueMark) {
  return cached.network === source.streamNetwork && cached.markNetwork === source.markStreamNetwork && cached.market.venue === source.market.venue &&
    cached.market.symbol === source.market.symbol && cached.market.venueSymbol === source.market.venueSymbol;
}

export function mergeVenueStreamTick(previous: VenueStreamPrices | undefined, source: VenueMark, tick: VenuePriceTick): VenueStreamPrices {
  return mergeVenueStreamTicks(previous, [{source, tick}]);
}

export function mergeVenueStreamTicks(previous: VenueStreamPrices | undefined, ticks: {source: VenueMark; tick: VenuePriceTick}[]): VenueStreamPrices {
  const cache = previous ?? {};
  let next: VenueStreamPrices | undefined;
  for (const {source, tick} of ticks) {
    const key = venuePriceKey(source);
    const saved = (next ?? cache)[key];
    const current = saved && sameSource(saved, source) ? saved : undefined;
    if (current?.[tick.kind] && current[tick.kind]!.at >= tick.at) continue;
    next ??= {...cache};
    const entry = {...current, market: source.market, network: source.streamNetwork, markNetwork: source.markStreamNetwork, [tick.kind]: tick};
    if (tick.kind === "funding" && source.market.venue === "BINANCE") {
      const hours = source.fundingIntervalHours;
      const slot = tick.fields.nextFundingTime;
      if (hours !== undefined && slot !== undefined && tick.at >= (source.tickerUpdatedAt ?? source.updatedAt) &&
          (!binanceSlotFitsPeriod(source.nextFundingTime, slot, tick.at, hours) ||
           contradictsObservedStep(current?.funding, slot, tick.at, hours))) {
        entry.rejectedFundingPeriod = {hours, at: tick.at};
      }
    }
    next[key] = entry;
  }
  return next ?? cache;
}

const HOUR_MS = 3_600_000;

// A live Binance next slot is compatible with the backend's period only when
// it is that period's first UTC slot after the observation and did not move
// earlier. Otherwise the stream contradicts the period and it is dropped,
// exactly as the backend would omit it for the same slot.
function binanceSlotFitsPeriod(previousNext: number | undefined, next: number, at: number, hours: number) {
  const period = hours * HOUR_MS;
  if (next % period !== 0 || next <= at || next - at > period) return false;
  return previousNext === undefined || next >= previousNext;
}

// Only infer a settled cadence close enough to the previous deadline to
// exclude missed slots, matching the backend observer's half-step bound.
function contradictsObservedStep(previous: VenuePriceTick | undefined, next: number, at: number, hours: number) {
  const prior = previous?.fields.nextFundingTime;
  if (prior === undefined || next === prior) return false;
  if (next < prior) return true;
  const step = next - prior;
  return at >= prior && at - prior < step / 2 && step !== hours * HOUR_MS;
}

const definedFields = (fields: Fields) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));

export function mergeVenuePriceSnapshot(source: VenueMark, cached: VenueStreamPrice | undefined, httpFailed: boolean, now = Date.now()): VenueMark {
  const stream = cached && sameSource(cached, source) ? cached : undefined;
  const mark = stream?.mark;
  const markLive = mark && freshVenueObservation(mark.at, now);
  const useMark = mark && mark.at >= source.updatedAt;
  let merged = {...source};
  if (useMark) {
    merged = {...merged, ...definedFields(mark.fields), updatedAt: mark.at, status: markLive ? "fresh" : "stale"};
    // Hyperliquid funds on every UTC hour: follow the accepted live mark, as
    // the backend does, so the countdown never stalls at zero.
    if (source.market.venue === "HYPERLIQUID" && merged.nextFundingTime !== undefined) {
      merged.nextFundingTime = (Math.floor(Math.max(mark.at, now) / HOUR_MS) + 1) * HOUR_MS;
    }
  } else if (httpFailed) {
    merged.status = "stale";
  }
  // Ticker events must never extend mark freshness. Each stream has its own
  // clock; a newer mark cannot overwrite price/24h fields from the ticker.
  if (stream?.ticker && stream.ticker.at >= (source.tickerUpdatedAt ?? source.updatedAt) && freshVenueObservation(stream.ticker.at, now)) {
    merged = {...merged, ...definedFields(stream.ticker.fields)};
  }
  const snapshotAt = source.tickerUpdatedAt ?? source.updatedAt;
  if (stream?.funding && stream.funding.at >= snapshotAt && freshVenueObservation(stream.funding.at, now)) {
    const {nextFundingTime: next, ...fields} = stream.funding.fields;
    merged = {...merged, ...definedFields(fields)};
    if (next !== undefined && next > now) merged.nextFundingTime = next;
    if (source.market.venue === "BINANCE" && merged.fundingIntervalHours !== undefined && next !== undefined &&
        !binanceSlotFitsPeriod(source.nextFundingTime, next, stream.funding.at, merged.fundingIntervalHours)) {
      merged = {...merged, fundingIntervalHours: undefined};
    }
  }
  if (source.market.venue === "BINANCE") {
    if (merged.nextFundingTime !== undefined && merged.nextFundingTime <= now) merged.nextFundingTime = undefined;
    const rejected = stream?.rejectedFundingPeriod;
    if (rejected && rejected.hours === merged.fundingIntervalHours && rejected.at >= snapshotAt) {
      merged.fundingIntervalHours = undefined;
    }
  }
  return merged;
}
