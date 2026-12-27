import { LeverageModal } from "../../LeverageModal";
import { useIsMobile } from "@/features/perps/hooks/useIsMobile";
import { useAccountSymbolLeverage } from "@/features/perps/hooks/useUserAccount";
import { Skeleton, SkeletonContainer } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { useMultiVenueCapabilities } from "@/features/perps/hooks/useMultiVenueCapabilities";

export function DesktopLeverageModal() {
  const { t } = useTranslation();
  const {symbol} = useTradeSymbol();
  const venue = useOrderFormStore((state) => state.venue);
  const multiVenue = useMultiVenueCapabilities(symbol);
  const selectedMarket = multiVenue.markets.find((entry) => entry.market.venue === venue)?.market;
  const { leverage, isLoading } = useAccountSymbolLeverage(symbol, venue);

  const isMobile = useIsMobile();

  if (isMobile) return null;
  return (
    <div className="flex items-center justify-between mb-3 mt-2">
      <span className="text-[13px] text-content-secondary">{t("Leverage")}</span>
      {!multiVenue.isFetched || multiVenue.isError || (multiVenue.enabled && !selectedMarket) ? (
        <Skeleton className="h-8 w-[78px]" aria-label={t("Loading")} />
      ) : <SkeletonContainer isLoading={isLoading}>
        <LeverageModal
          leverage={leverage}
          symbol={symbol}
          market={selectedMarket}
          label={`${symbol} Leverage`}
          trigger={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8 gap-1 px-4 pr-3 text-[14px]"
            >
              {leverage || '20'}x
              <ChevronDown size={18} className="text-content-muted" />
            </Button>
          }
        />
      </SkeletonContainer>}
    </div>
  );
}

export const MobileLeverageModal = () => {
  const { t } = useTranslation();
  const {symbol} = useTradeSymbol();
  const venue = useOrderFormStore((state) => state.venue);
  const multiVenue = useMultiVenueCapabilities(symbol);
  const selectedMarket = multiVenue.markets.find((entry) => entry.market.venue === venue)?.market;
  const { leverage, isLoading } = useAccountSymbolLeverage(symbol, venue);

  if (!multiVenue.isFetched || multiVenue.isError || (multiVenue.enabled && !selectedMarket)) {
    return <span className="text-[12px] text-content-muted">{t("Choose Venue")}</span>;
  }

  return (
    <SkeletonContainer isLoading={isLoading}>
      <LeverageModal
        leverage={leverage}
        symbol={symbol}
        market={selectedMarket}
        label={`${symbol} Leverage`}
        trigger={
          <Button unstyled
            type="button"
            className="inline-flex h-9 min-w-[86px] shrink-0 items-center justify-center gap-2 rounded border border-edge px-4 text-[13px] font-semibold text-content transition-colors"
          >
            {leverage}x
            <ChevronDown size={14} className="text-content-muted" />
          </Button>
        }
      />
    </SkeletonContainer>
  );
};
