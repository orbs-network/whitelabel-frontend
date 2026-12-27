import type { MarketInfo } from "@/features/perps/api/markets";
import type { SymbolConfig } from "@/features/perps/api/tee";

// Canonical USDT/USDC identity and precision come from the signed config,
// allowing an explicitly configured venue market without Binance metadata.
export function configuredMarketMetadata(symbol: string, config: SymbolConfig | undefined): MarketInfo | undefined {
  const match = /^(.*)(USDT|USDC)$/.exec(symbol);
  const precision = (increment: string | undefined) => {
    if (!increment || !/^\d+(\.\d+)?$/.test(increment) ||
        !Number.isFinite(Number(increment)) || Number(increment) <= 0) return undefined;
    return (increment.split(".")[1] ?? "").replace(/0+$/, "").length;
  };
  const pricePrecision = precision(config?.tickSize);
  const quantityPrecision = precision(config?.stepSize);
  if (!config || config.symbol !== symbol || !match?.[1] ||
      pricePrecision === undefined || quantityPrecision === undefined) return undefined;
  return {
    symbol, baseAsset: match[1], quoteAsset: match[2], displayName: `${match[1]}/${match[2]}`,
    pricePrecision, quantityPrecision,
  };
}
