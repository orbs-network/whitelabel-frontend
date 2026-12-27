import BigNumber from "perps-bignumber";
import { formatNumber, formatVolume } from "../utils/formatting";

function formatFixed(value: number, precision: number): string {
  const rounded = new BigNumber(value).decimalPlaces(precision, BigNumber.ROUND_HALF_UP);
  const formatted = formatNumber(rounded.toFixed(), { decimalScale: precision });
  if (precision === 0) return formatted;
  const [whole, fraction = ""] = formatted.split(".");
  return `${whole}.${fraction.padEnd(precision, "0")}`;
}

export function formatMarketPrice(
  price: number | undefined,
  precision: number,
): string {
  if (price === undefined || !Number.isFinite(price) || price <= 0) return "--";
  return formatFixed(price, precision);
}

export function formatMarketPriceChange(
  price: number | undefined,
  priceChangePercent: number | undefined,
  precision: number,
): string {
  if (
    price === undefined || !Number.isFinite(price) || price <= 0 ||
    priceChangePercent === undefined || !Number.isFinite(priceChangePercent)
  ) {
    return "-- / --";
  }
  const denominator = 100 + priceChangePercent;
  if (denominator <= 0) return "-- / --";
  const change = (price * priceChangePercent) / denominator;
  if (!Number.isFinite(change)) return "-- / --";
  const sign = priceChangePercent >= 0 ? "+" : "-";
  const percentage = formatFixed(Math.abs(priceChangePercent), 2).replaceAll(",", "");
  return `${sign}${formatFixed(Math.abs(change), precision)} / ${sign}${percentage}%`;
}

export function formatMarketFunding(
  rate: number | undefined,
  intervalHours?: number,
): string {
  if (rate === undefined || !Number.isFinite(rate)) return "--";
  const percentage = rate * 100;
  if (!Number.isFinite(percentage)) return "--";
  const sign = rate < 0 ? "-" : rate > 0 ? "+" : "";
  const interval = intervalHours !== undefined && Number.isFinite(intervalHours) && intervalHours > 0
    ? `/${intervalHours}h`
    : "";
  return `${sign}${formatFixed(Math.abs(percentage), 4)}%${interval}`;
}

export function formatMarketOpenInterest(notional: number | undefined): string {
  if (notional === undefined || !Number.isFinite(notional) || notional < 0) return "--";
  return `$${formatVolume(notional)}`;
}

export function formatMarketOpenInterestDetail(notional: number | undefined): string {
  if (notional === undefined || !Number.isFinite(notional) || notional < 0) return "--";
  return `$${formatFixed(notional, 2)}`;
}
