import Image from "next/image";
import { Button } from "@/components/ui/button";
import { useId, useMemo, useState } from "react";
import BN from "perps-bignumber";
import { ArrowLeftRight } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TokenLogo } from "@/features/perps/components/token-logo";
import { Skeleton } from "@/components/ui/skeleton";
import { StalePriceLabel } from "@/features/perps/components/StalePriceLabel";
import {
  formatMarketFunding, formatMarketOpenInterest, formatMarketOpenInterestDetail,
  formatMarketPrice, formatMarketPriceChange,
} from "@/features/perps/components/marketsListFormatting";
import { useCurrentPartnerChainKey } from "@/features/perps/hooks/useCurrentPartnerChain";
import { useIsMobile } from "@/features/perps/hooks/useIsMobile";
import { useSelectTradeSymbol, useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useSymbolConfig } from "@/features/perps/hooks/useSymbolConfig";
import { useTradingMarkets, venueLabel } from "@/features/perps/hooks/useTradingMarkets";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { useFormMarginInfo } from "@/features/perps/hooks/order-form/useFormMarginInfo";
import { DEFAULT_TRADING_FEE_RATE_BPS } from "@/features/perps/lib/margin";
import { cheapestFunding, formatFundingRate, FUNDING_COMPARISON_HOURS, fundingRatePerComparisonPeriod } from "@/features/perps/lib/fundingRate";
import { cn, getDisplaySymbol } from "@/features/perps/lib/utils";
import { formatNumber, formatVolume } from "@/features/perps/utils/formatting";
import { useVenueComparison, type VenueComparisonRow } from "./useVenueComparison";
import { getVenueComparisonMarkets, type VenueComparisonMarket } from "./venueComparisonMarkets";
import { typedComparisonQuantity } from "./venueExecutionSavings";
import { useVenueExecutionSavings } from "./useVenueExecutionSavings";

const COMING_SOON_VENUES = [
  { name: "Lighter", logo: "/venue-logos/lighter.svg" },
  { name: "dYdX", logo: "/venue-logos/dydx.svg" },
  { name: "Bybit", logo: "/venue-logos/bybit.svg" },
] as const;


function VenueRow({ row, onSelect, loading, betterFunding }: { row: VenueComparisonRow; betterFunding: boolean; onSelect: (market: VenueComparisonMarket) => void; loading: boolean }) {
  const { t } = useTranslation();
  const selectedVenue = useOrderFormStore((state) => state.venue);
  const { maxLeverage } = useSymbolConfig(row.market.symbol, row.market.venue);
  const { market, price, status } = row;
  const initialLoading = loading && !price;
  const fresh = status === "fresh";
  const stats = price?.venueStatistics;
  const precision = market.pricePrecision ?? 2;
  const change = fresh ? stats?.priceChangePercent : undefined;
  const volume = fresh ? stats?.quoteVolume24h : undefined;
  const funding = fresh ? price?.fundingRate : undefined;
  const interest = fresh ? row.openInterestNotional : undefined;
  const isCurrent = selectedVenue === market.venue;
  const hasVolume = volume !== undefined && Number.isFinite(volume) && volume >= 0;
  const color = (value: number | undefined) => value === undefined
    ? "text-content-muted" : value >= 0 ? "text-up" : "text-down";

  return (
    <TableRow
      aria-label={`${venueLabel(market.venue)} ${getDisplaySymbol(market.symbol)}`}
      className={cn("cursor-pointer border-edge/50 text-[12px] hover:bg-hover has-[:focus-visible]:bg-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-accent-primary [&_td]:px-3 [&_td]:py-2.5 [&_td]:text-left", isCurrent && "bg-accent-primary/5")}
      onClick={() => onSelect(market)}
    >
      <TableCell>
        <Button unstyled
          type="button"
          aria-label={`${t("Select")} ${venueLabel(market.venue)}`}
          aria-pressed={isCurrent}
          className="inline-flex min-h-8 w-full cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-content outline-none"
          onClick={(event) => { event.stopPropagation(); onSelect(market); }}
        >
          <Image unoptimized
            src={market.venue === "BINANCE" ? "/venue-logos/binance.png" : "/venue-logos/hyperliquid.svg"}
            alt=""
            width={20}
            height={20}
            className="h-5 w-5 shrink-0 object-contain"
          />
          <span>
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[13px] leading-4 font-medium text-content">
              {venueLabel(market.venue)}
              {isCurrent && <span className="rounded bg-accent-primary/10 px-1.5 py-0.5 text-[9px] leading-3 text-accent-primary">{t("Current")}</span>}
            </span>
            {(market.openEnabled === false || status !== "fresh") && <span className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[10px] leading-3 text-content-muted">
              {market.openEnabled === false && <span>{t("Close only")}</span>}
              {status === "stale" && <StalePriceLabel isStale />}
              {status === "unavailable" && !initialLoading && <span>{t("Unavailable")}</span>}
            </span>}
          </span>
        </Button>
      </TableCell>
      <TableCell className="text-content-secondary" translate="no">{market.venue === "HYPERLIQUID" ? "USDC" : market.quoteAsset || "--"}</TableCell>
      <TableCell className="whitespace-nowrap text-content tabular-nums">
        {initialLoading ? <Skeleton className="h-4 w-16" /> : formatMarketPrice(stats?.lastPrice, precision)}
      </TableCell>
      <TableCell className={cn("whitespace-nowrap tabular-nums", color(change))}>
        {initialLoading ? <Skeleton className="h-4 w-20" /> : formatMarketPriceChange(price?.price, change, precision)}
      </TableCell>
      <TableCell
        title={hasVolume ? `$${formatNumber(volume, { decimalScale: 2 })}` : undefined}
        className="whitespace-nowrap text-content tabular-nums"
      >
        {initialLoading ? <Skeleton className="h-4 w-16" /> : hasVolume ? `$${formatVolume(volume)}` : "--"}
      </TableCell>
      <TableCell
        title={funding === undefined ? t("Venue funding unavailable") : price?.fundingIntervalHours ? t("Venue funding per displayed interval") : t("Venue funding; interval unavailable")}
        className={cn("whitespace-nowrap tabular-nums", color(funding))}
      >
        {initialLoading ? <Skeleton className="h-4 w-16" /> : formatMarketFunding(funding, price?.fundingIntervalHours)}
      </TableCell>
      <TableCell className={cn("whitespace-nowrap tabular-nums", betterFunding && "font-medium text-up")}>
        {initialLoading ? <Skeleton className="h-4 w-16" /> : formatFundingRate(fundingRatePerComparisonPeriod(funding, price?.fundingIntervalHours), FUNDING_COMPARISON_HOURS)}
      </TableCell>
      <TableCell title={formatMarketOpenInterestDetail(interest)} className="whitespace-nowrap text-content tabular-nums">
        {initialLoading ? <Skeleton className="h-4 w-16" /> : formatMarketOpenInterest(interest)}
      </TableCell>
      <TableCell className="whitespace-nowrap text-content-secondary tabular-nums">
        {maxLeverage !== undefined && Number.isFinite(maxLeverage) && maxLeverage > 0 ? `${maxLeverage}x` : "--"}
      </TableCell>
    </TableRow>
  );
}

function ComparisonContent({ symbol, onSelect }: { symbol: string; onSelect: (market: VenueComparisonMarket) => void }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { rows, isLoading } = useVenueComparison(symbol, true);
  const side = useOrderFormStore((state) => state.side);
  const bestVenue = cheapestFunding(rows.map(({market, price, status}) => ({
    key: market.venue, fundingRate: status === "fresh" ? price?.fundingRate : undefined,
    fundingIntervalHours: price?.fundingIntervalHours,
  })), side === "BUY" ? "LONG" : "SHORT");
  return (
    <>
      {isMobile && <div className="flex items-center justify-end gap-1.5 px-4 pb-2 text-[11px] text-content-muted"><ArrowLeftRight aria-hidden="true" size={14} />{t("Swipe sideways to see more")}</div>}
      <Table
        aria-label={t("Venue price comparison")}
        aria-busy={isLoading}
        className="min-w-[1040px]"
        containerProps={{ className: "max-h-[60dvh] overscroll-contain border-y border-edge" }}
      >
        <TableHeader className="sticky top-0 z-10 bg-base">
          <TableRow className="hover:bg-base [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-[10px] [&_th]:font-medium [&_th]:tracking-wide [&_th]:text-content-muted [&_th]:uppercase">
            {["Venue", "Quote", "Last Price", "24h Change", "24h Volume", "Funding", "Funding (8h)", "Open Interest", "Max leverage"].map((label) => (
              <TableHead key={label}>{t(label)}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{rows.map((row) => <VenueRow key={`${row.market.venue}:${row.market.venueSymbol}`} row={row} betterFunding={row.market.venue === bestVenue} onSelect={onSelect} loading={isLoading} />)}</TableBody>
      </Table>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 text-xs">
        <span className="font-medium text-content-muted">{t("Coming soon")}</span>
        {COMING_SOON_VENUES.map((venue) => (
          <span key={venue.name} translate="no" className="inline-flex items-center gap-1.5 text-content-muted">
            <Image unoptimized src={venue.logo} alt="" width={16} height={16} className="h-4 w-4 shrink-0 object-contain opacity-50 grayscale" />
            {venue.name}
          </span>
        ))}
      </div>
    </>
  );
}

// The order the user is building, as a coin quantity for the estimate.
function useComparisonOrder() {
  const side = useOrderFormStore((state) => state.side);
  const orderType = useOrderFormStore((state) => state.uiOrderType);
  const sizeValue = useOrderFormStore((state) => state.sizeValue);
  const sizeUnit = useOrderFormStore((state) => state.sizeUnit);
  const sizeSource = useOrderFormStore((state) => state.sizeSource);
  const marginPercent = useOrderFormStore((state) => state.marginPercent);
  const { marginInfo, selectedOrderPrice, currentPrice, feeRateBps, effectiveReduceOnly } = useFormMarginInfo();
  const quantity = marginInfo.hasValidQuantity ? marginInfo.derivedQuantity
    : !effectiveReduceOnly && sizeSource === "input"
      ? typedComparisonQuantity(sizeValue, sizeUnit, Number(selectedOrderPrice) > 0 ? selectedOrderPrice : currentPrice)
      : "0";
  // Limit orders set their own price, so only market orders can save on price.
  const enabled = orderType === "MARKET" && quantity !== "0";
  // Identifies what the user entered; the quantity itself moves with the price.
  const orderKey = JSON.stringify([orderType, effectiveReduceOnly, sizeSource, sizeUnit,
    sizeSource === "input" ? sizeValue : marginPercent]);
  return { side, quantity, orderKey, enabled, feeRateBps: feeRateBps ?? DEFAULT_TRADING_FEE_RATE_BPS };
}

function ComparisonControl({ symbol, markets }: { symbol: string; markets: VenueComparisonMarket[] }) {
  const { t } = useTranslation();
  const comparisonLabelId = useId();
  const [open, setOpen] = useState(false);
  const selectTradeSymbol = useSelectTradeSymbol();
  const selectedVenue = useOrderFormStore((state) => state.venue);
  const order = useComparisonOrder();
  const { savings } = useVenueExecutionSavings({ markets, currentVenue: selectedVenue, ...order });
  const savingsMarket = savings ? markets.find((market) => market.venue === savings.venue) : undefined;
  function selectVenue(market: VenueComparisonMarket) {
    setOpen(false);
    if (market.venue !== selectedVenue) {
      selectTradeSymbol(market.symbol, market.venue);
    }
  }
  const amountLabel = savings ? `$${formatNumber(savings.amount, { decimalScale: 2 })}` : "";
  const savingsText = savings ? `${t("Save")} ${amountLabel} ${t("on")} ${venueLabel(savings.venue)}` : "";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div className="mt-4 mb-3 flex items-center gap-3 text-[11px] leading-4 text-content/60" aria-hidden="true">
        <span className="h-px flex-1 bg-edge/60" />
        <span>{t("or")}</span>
        <span className="h-px flex-1 bg-edge/60" />
      </div>
      <div className="group relative flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-xl bg-hover/60 px-3 py-3 text-center text-content hover:bg-hover">
        <DialogTrigger asChild>
          <Button unstyled
            type="button"
            aria-labelledby={comparisonLabelId}
            className="absolute inset-0 h-full w-full cursor-pointer rounded-xl border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
          />
        </DialogTrigger>
        {savings && savingsMarket && (
          <Button unstyled
            type="button"
            aria-label={`${savingsText}. ${t("Switch venue")}`}
            title={t("Estimated from current order books and your trading fee for this size. USD, USDT and USDC are treated as $1. Excludes funding; the actual fill may differ.")}
            className="relative z-10 cursor-pointer border-0 bg-transparent p-0 text-[13px] leading-[18px] font-medium text-content hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
            onClick={() => selectVenue(savingsMarket)}
          >
            {t("Save")} <span className="text-up tabular-nums">{amountLabel}</span> {t("on")} <span translate="no">{venueLabel(savings.venue)}</span>
          </Button>
        )}
        <span id={comparisonLabelId} className="pointer-events-none relative text-[12px] leading-4 text-content/70 underline decoration-content/40 underline-offset-2 group-hover:text-content">
          {t("Compare {{symbol}} prices across venues", { symbol: getDisplaySymbol(symbol) })}
        </span>
      </div>
      <DialogContent className="min-[1000px]:w-[calc(100vw-24px)] min-[1000px]:max-w-[1120px] gap-0 p-0">
        <DialogHeader className="px-5 py-5 pr-14">
          <div className="flex items-center gap-3">
            <TokenLogo symbol={getDisplaySymbol(symbol)} className="h-8 w-8" />
            <div className="space-y-1">
              <DialogTitle className="text-left text-lg">{t("Compare prices")}</DialogTitle>
              <DialogDescription className="pt-0"><span translate="no">{getDisplaySymbol(symbol)}</span> · {t("Market data by venue")}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <ComparisonContent symbol={symbol} onSelect={selectVenue} />
      </DialogContent>
    </Dialog>
  );
}

export function CompareVenuePrices() {
  const { symbol } = useTradeSymbol();
  const { availableBalance, marginInfo } = useFormMarginInfo();
  const sizeValue = useOrderFormStore((state) => state.sizeValue);
  const sizeSource = useOrderFormStore((state) => state.sizeSource);
  const partnerChainKey = useCurrentPartnerChainKey();
  const { data: catalog, isLoading } = useTradingMarkets();
  const markets = useMemo(() => getVenueComparisonMarkets(catalog, symbol), [catalog, symbol]);
  const size = new BN(sizeSource === "input" ? sizeValue || "0" : marginInfo.derivedQuantity || "0");
  const balance = new BN(availableBalance);
  if (isLoading || markets.length < 2 || !size.isFinite() || !size.gt(0) || !balance.isFinite() || !balance.gt(0)) return null;
  // Remounting closes the dialog and discards reads after an identity change.
  const identity = JSON.stringify([partnerChainKey, symbol, markets.map((market) => [market.venue, market.venueSymbol])]);
  return <ComparisonControl key={identity} symbol={symbol} markets={markets} />;
}
