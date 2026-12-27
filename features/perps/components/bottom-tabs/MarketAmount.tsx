import { Skeleton } from "@/components/ui/skeleton";
import {
  useFormatSymbolAmount,
  useIsSymbolMarketLoading,
} from "@/features/perps/hooks/useFormatting";
import { cn } from "@/features/perps/lib/utils";
import { useHyperliquidSizeDecimals } from "@/features/perps/hooks/useVenueSizeRules";
import type { Venue } from "@/features/perps/types";

interface MarketAmountProps {
  amount?: number | string | bigint;
  symbol?: string;
  scaled?: "quantity" | "price" | "domainPrice";
  // The row's venue market: a Hyperliquid size is shown on HL's own size step.
  venue?: Venue;
  venueSymbol?: string;
  prefix?: string;
  suffix?: React.ReactNode;
  className?: string;
  skeletonClassName?: string;
}

export function MarketAmount(props: MarketAmountProps) {
  const { scaled, venue, symbol, venueSymbol } = props;
  if (scaled === "quantity" && venue === "HYPERLIQUID" && symbol && venueSymbol) {
    return <HyperliquidQuantityAmount {...props} />;
  }
  return <MarketAmountView {...props} />;
}

function HyperliquidQuantityAmount(props: MarketAmountProps) {
  const sizeDecimals = useHyperliquidSizeDecimals(props);
  return <MarketAmountView {...props} venueQuantityPrecision={sizeDecimals} />;
}

function MarketAmountView({
  amount,
  symbol,
  scaled,
  venueQuantityPrecision,
  prefix = "",
  suffix,
  className,
  skeletonClassName,
}: MarketAmountProps & { venueQuantityPrecision?: number }) {
  const formatAmount = useFormatSymbolAmount();
  const isMarketLoading = useIsSymbolMarketLoading(symbol);

  return (
    <span className={cn("relative inline-block", className)}>
      <span className={isMarketLoading ? "invisible" : undefined}>
        {prefix}
        {formatAmount(amount, symbol, scaled, venueQuantityPrecision)}
        {suffix}
      </span>
      {isMarketLoading && (
        <Skeleton
          className={cn(
            "absolute left-0 top-1/2 h-3 w-full -translate-y-1/2",
            skeletonClassName,
          )}
        />
      )}
    </span>
  );
}
