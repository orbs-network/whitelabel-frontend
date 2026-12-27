// Funding rates are per venue period: Binance charges every 8h (some symbols
// 4h or 1h), Hyperliquid every hour. A raw rate is meaningless without its
// period, so comparisons always use a common 8h basis, and a rate whose
// period the backend did not confirm is shown raw and never compared.

export const FUNDING_COMPARISON_HOURS = 8;

export type FundingSide = "LONG" | "SHORT";

export interface FundingQuote {
  fundingRate?: number;
  fundingIntervalHours?: number;
}

/** A whole-hour period that divides a day, or undefined. */
export function validFundingIntervalHours(hours: unknown): number | undefined {
  return typeof hours === "number" && Number.isInteger(hours) && hours > 0 && hours <= 24 && 24 % hours === 0
    ? hours
    : undefined;
}

export function fundingPeriodLabel(hours?: number): string {
  const valid = validFundingIntervalHours(hours);
  return valid === undefined ? "" : `/${valid}h`;
}

export function formatFundingRate(rate: number | undefined, hours?: number, decimals = 4): string {
  if (rate === undefined || !Number.isFinite(rate)) return "--";
  return `${(rate * 100).toFixed(decimals)}%${fundingPeriodLabel(hours)}`;
}

/** The rate over FUNDING_COMPARISON_HOURS, or undefined when not comparable. */
export function fundingRatePerComparisonPeriod(rate: number | undefined, hours?: number): number | undefined {
  const valid = validFundingIntervalHours(hours);
  if (rate === undefined || !Number.isFinite(rate) || valid === undefined) return undefined;
  const converted = (rate * FUNDING_COMPARISON_HOURS) / valid;
  return Number.isFinite(converted) ? converted : undefined;
}

/**
 * The key of the quote with the cheapest funding for a position side, on the
 * 8h basis. Longs pay a positive rate, shorts receive it. Undefined when fewer
 * than two quotes are comparable or the best is tied: no highlight.
 */
export function cheapestFunding<T extends FundingQuote & { key: string }>(quotes: readonly T[], side: FundingSide): string | undefined {
  const comparable = quotes
    .map((quote) => ({ key: quote.key, cost: fundingRatePerComparisonPeriod(quote.fundingRate, quote.fundingIntervalHours) }))
    .filter((quote): quote is { key: string; cost: number } => quote.cost !== undefined)
    .map((quote) => ({ key: quote.key, cost: side === "LONG" ? quote.cost : -quote.cost }));
  if (comparable.length < 2 || comparable.length !== quotes.length) return undefined;
  comparable.sort((a, b) => a.cost - b.cost);
  return comparable[0].cost < comparable[1].cost ? comparable[0].key : undefined;
}

/** Sort comparator on the 8h basis; quotes without a period sort last either way. */
export function compareFundingForSort(a: FundingQuote, b: FundingQuote, direction: "asc" | "desc"): number {
  const left = fundingRatePerComparisonPeriod(a.fundingRate, a.fundingIntervalHours);
  const right = fundingRatePerComparisonPeriod(b.fundingRate, b.fundingIntervalHours);
  if (left === undefined || right === undefined) {
    return left === undefined ? (right === undefined ? 0 : 1) : -1;
  }
  return direction === "asc" ? left - right : right - left;
}
