import Image from "next/image";
import { Table } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { TradingServiceError } from "./TradingServiceError";
import { isPriceStale } from "@/features/perps/utils/priceFreshness";
import * as React from "react";
import { marketDisplaySymbol } from "@/features/perps/utils/marketDisplaySymbol";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Search, Star, X } from "lucide-react";
import {
  TableVirtuoso,
  type ItemProps,
  type TableComponents,
} from "react-virtuoso";
import { useTradingMarkets, tradingMarketKey, venueLabel, type TradingMarket } from "@/features/perps/hooks/useTradingMarkets";
import { useVenuePriceSelector, useVenuePrice } from "@/features/perps/hooks/useVenuePrices";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import type { PriceData, Venue } from "@/features/perps/types";
import { useFavoritesStore } from "../stores/favoritesStore";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { TokenLogo } from "@/features/perps/components/token-logo";
import { useIsMobile } from "../hooks/useIsMobile";
import {
  formatDisplayPrice,
  formatVolume,
  formatNumber,
} from "../utils/formatting";
import { useSymbolConfig } from "@/features/perps/hooks/useSymbolConfig";
import { Skeleton, SkeletonContainer } from "@/components/ui/skeleton";
import {
  cn,
  compareSymbols,
  getDisplaySymbol,
  getSymbolWithoutQuoteAsset,
} from "@/features/perps/lib/utils";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SortableColumnHead } from "./bottom-tabs/SortableColumnHead";
import {
  DEFAULT_ASSET_SORT_DIRECTIONS,
  getDefaultAssetSort,
  sortAssetSymbols,
  type AssetSortKey,
  type AssetSortState,
  type SortDirection,
} from "./marketsListSort";
import {
  useSelectTradeSymbol,
  useTradeSymbol,
} from "@/features/perps/hooks/useSelectTradeSymbol";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { partner } from "@/features/perps/config/partners";
import { formatMarketFunding, formatMarketOpenInterest } from "./marketsListFormatting";
import { MARKET_CATEGORIES, matchesMarketCategory, type MarketCategory } from "./marketCategories";
import { useMarketCategories } from "@/features/perps/hooks/useMarketCategories";

const MARKET_SORT_LABELS: Record<AssetSortKey, string> = {
  preferred: "preferred assets",
  asset: "asset",
  price: "price",
  change: "24h change",
  volume: "24h volume",
  funding: "funding",
  openInterest: "open interest",
};

const MARKET_HEADER_ROW_CLASS =
  "sticky top-0 z-10 h-[30px] border-b border-edge/60 bg-base hover:!bg-base [&_th]:text-[12px] [&_th]:text-content-muted";

const DESKTOP_MARKET_COLUMN_WIDTHS = [
  "36px",
  "220px",
  "112px",
  "170px",
  "182px",
  "130px",
  "130px",
];
const MOBILE_MARKET_COLUMN_WIDTHS = ["32px", "128px", "78px", "70px", "76px", "130px", "130px"];
const EMPTY_MARKET_PRIORITY_SYMBOLS: readonly string[] = [];
const EMPTY_ORDER: string[] = [];

type MarketTableSortState = {
  column: AssetSortKey;
  direction: SortDirection;
};

type MarketListVariant = "mobile" | "desktop";

type MarketHeaderColumn = {
  column: AssetSortKey;
  label: string;
  className: string;
};

const MOBILE_MARKET_HEADER_COLUMNS: MarketHeaderColumn[] = [
  {
    column: "asset",
    label: "Symbol",
    className: "w-[128px] px-2",
  },
  {
    column: "volume",
    label: "Volume",
    className: "w-[78px] px-2",
  },
  {
    column: "price",
    label: "Last Price",
    className: "w-[70px] px-2",
  },
  {
    column: "change",
    label: "24h",
    className: "w-[76px] px-2",
  },
  { column: "funding", label: "Funding", className: "px-2" },
  { column: "openInterest", label: "Open Interest", className: "px-2" },
];

const DESKTOP_MARKET_HEADER_COLUMNS: MarketHeaderColumn[] = [
  {
    column: "asset",
    label: "Asset",
    className: "w-[220px] px-2",
  },
  {
    column: "price",
    label: "Last Price",
    className: "w-[112px] px-2",
  },
  {
    column: "change",
    label: "24h Change",
    className: "w-[170px] px-2",
  },
  {
    column: "volume",
    label: "24h Volume",
    className: "w-[182px] px-2",
  },
  { column: "funding", label: "Funding", className: "px-2" },
  { column: "openInterest", label: "Open Interest", className: "px-2" },
];

function MarketSortableHead({
  column,
  label,
  className,
  sort,
  onSort,
  getNextDirection,
}: MarketHeaderColumn & {
  sort: MarketTableSortState;
  onSort: (key: AssetSortKey) => void;
  getNextDirection: (key: AssetSortKey) => SortDirection;
}) {
  const { t } = useTranslation();
  return (
    <SortableColumnHead
      column={column}
      label={t(label)}
      sort={sort}
      sortLabel={t(MARKET_SORT_LABELS[column])}
      onSort={onSort}
      defaultDirection={DEFAULT_ASSET_SORT_DIRECTIONS[column]}
      nextDirection={getNextDirection(column)}
      iconSize={12}
      className={className}
      buttonClassName="text-content-muted hover:text-content"
    />
  );
}

function normalizeLeverageBadgeValue(maxLeverage: unknown) {
  const leverage =
    typeof maxLeverage === "number"
      ? maxLeverage
      : typeof maxLeverage === "string"
        ? Number(maxLeverage)
        : undefined;

  return leverage !== undefined && Number.isFinite(leverage)
    ? leverage
    : undefined;
}

function MarketLeverageBadge({
  maxLeverage,
  isLoading,
}: {
  maxLeverage?: number;
  isLoading: boolean;
}) {
  const leverage = normalizeLeverageBadgeValue(maxLeverage);

  return (
    <SkeletonContainer
      isLoading={isLoading && leverage === undefined}
      className="h-[18px] w-9 shrink-0"
      loaderClassName="h-[18px] w-9 rounded"
    >
      <span className="inline-flex h-[18px] w-9 shrink-0 items-center justify-center rounded bg-up/10 px-1 py-0 text-[10px] font-bold leading-none text-up">
        {leverage !== undefined ? `${leverage}x` : "--"}
      </span>
    </SkeletonContainer>
  );
}

type MarketTableRowProps = ItemProps<TradingMarket> & {
  className?: string;
};

function VenueIcon({ venue, className }: { venue: Venue; className: string }) {
  return (
    <Image unoptimized
      src={venue === "BINANCE" ? "/venue-logos/binance.png" : "/venue-logos/hyperliquid.svg"}
      alt=""
      width={16}
      height={16}
      className={cn("shrink-0 object-contain", className)}
    />
  );
}

function MarketRowCells({
  market,
  isMobile,
}: {
  market: TradingMarket;
  isMobile: boolean;
}) {
  const symbol = market.symbol;
  const venueDescription = market.venue && market.openEnabled === false ? "close only" : "";
  const baseAsset = market.baseAsset ?? "";
  const quoteAsset = market.quoteAsset ?? "";
  const pairLabel = baseAsset && quoteAsset ? `${baseAsset}-${quoteAsset}` : symbol;
  const pricePrecision = market.pricePrecision ?? 2;
  const { maxLeverage, isLoading: isLeverageLoading } =
    useSymbolConfig(symbol, market.venue);
  const observedPrice = useVenuePrice(symbol, market.venue);
  const priceData = market.venue && observedPrice?.venueStatistics?.venueSymbol !== market.venueSymbol ? undefined : observedPrice;
  const price = priceData?.price;
  const priceChangePercent = market.venue ? priceData?.venueStatistics?.priceChangePercent : priceData?.priceChangePercent;
  const volume24h = market.venue ? priceData?.venueStatistics?.quoteVolume24h : priceData?.volume24h;
  const isPositive =
    priceChangePercent !== undefined && priceChangePercent >= 0;
  const changeColorClass =
    priceChangePercent === undefined
      ? "text-content-muted"
      : isPositive
        ? "text-up"
        : "text-down";
  const { toggleFavorite, isFavorite } = useFavoritesStore();
  const favoriteKey = tradingMarketKey(market);
  const fav = isFavorite(favoriteKey);
  const hasPrice = !!price && price > 0;
  const hasVolume = volume24h !== undefined && Number.isFinite(volume24h);

  const priceChangePercentF = formatNumber(priceChangePercent, {
    decimalScale: 2,
    suffix: "%",
  });
  const priceF = formatNumber(price ?? 0, {
    decimalScale: pricePrecision ?? 2,
  });
  const fullVolumeF = hasVolume
    ? `$${formatNumber(Math.round(volume24h), { decimalScale: 0 })}`
    : "--";
  const changeValueF = useMemo(() => {
    if (
      !price ||
      priceChangePercent === undefined ||
      !Number.isFinite(priceChangePercent)
    ) {
      return "-- / --";
    }
    const denominator = 100 + priceChangePercent;
    const change =
      denominator === 0 ? 0 : (price * priceChangePercent) / denominator;
    const sign = priceChangePercent >= 0 ? "+" : "-";
    const absChange = Math.abs(change);
    const decimalScale = absChange >= 10 ? 0 : absChange >= 1 ? 2 : 4;
    return `${sign}${formatNumber(absChange, { decimalScale })} / ${sign}${Math.abs(priceChangePercent).toFixed(2)}%`;
  }, [price, priceChangePercent]);

  const stale = !priceData || isPriceStale(priceData);
  const funding = stale ? undefined : priceData?.fundingRate;
  const oi = stale ? undefined : priceData?.venueStatistics?.openInterestNotional;
  const additionalCells = <>
    <TableCell className="px-2 py-0 tabular-nums">{formatMarketFunding(funding, priceData?.fundingIntervalHours)}</TableCell>
    <TableCell className="px-2 py-0 tabular-nums">{formatMarketOpenInterest(oi)}</TableCell>
  </>;

  if (isMobile) {
    return (
      <>
        <TableCell className="w-8 px-0 py-0 text-center">
          <Button unstyled
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(favoriteKey);
            }}
            className="inline-flex h-9 w-8 items-center justify-center"
          >
            <Star
              size={16}
              className={
                fav ? "text-warning fill-warning" : "text-content-muted"
              }
            />
          </Button>
        </TableCell>

        <TableCell className="w-[128px] px-2 py-0">
          <div className="flex h-9 min-w-0 items-center gap-1.5 whitespace-nowrap">
            <span className="min-w-0 truncate text-[14px] font-semibold text-content">
              {pairLabel}
              {venueDescription && <span className="block text-[11px] font-normal text-content-secondary">{venueDescription}</span>}
            </span>
            <MarketLeverageBadge
              maxLeverage={maxLeverage}
              isLoading={isLeverageLoading}
            />
          </div>
        </TableCell>

        <TableCell className="w-[78px] px-2 py-0">
          <SkeletonContainer
            isLoading={!hasVolume}
            className="flex h-9 items-center"
            loaderClassName="h-3 w-14"
          >
            <div className="text-[12px] font-normal leading-none text-content">
              ${formatVolume(volume24h ?? 0)}
            </div>
          </SkeletonContainer>
        </TableCell>

        <TableCell className="w-[70px] px-2 py-0">
          <SkeletonContainer
            isLoading={!hasPrice}
            className="flex h-9 items-center"
            loaderClassName="h-4 w-16"
          >
            <div className="text-[12px] font-normal leading-none text-content">
              {formatDisplayPrice(price ?? 0)}
            </div>
          </SkeletonContainer>
        </TableCell>

        <TableCell className="w-[76px] px-2 py-0">
          <SkeletonContainer
            isLoading={!hasPrice}
            className="flex h-9 items-center"
            loaderClassName="h-3 w-14"
          >
            <div className={`text-[12px] leading-none ${changeColorClass}`}>
              {isPositive ? "+" : ""}
              {priceChangePercentF}
            </div>
          </SkeletonContainer>
        </TableCell>
        {additionalCells}
      </>
    );
  }

  return (
    <>
      <TableCell className="w-9 px-0 py-0 text-center">
        <Button unstyled
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(favoriteKey);
          }}
          className="inline-flex h-[40px] w-8 items-center justify-center transition-transform hover:scale-110"
        >
          <Star
            size={14}
            className={
              fav
                ? "text-warning fill-warning"
                : "text-content-muted hover:text-warning"
            }
          />
        </Button>
      </TableCell>

      <TableCell className="w-[220px] px-2 py-0">
        <div className="flex h-[40px] min-w-0 items-center whitespace-nowrap">
          <div className="flex min-w-0 items-center gap-1.5 leading-none">
            <span className="min-w-0 truncate text-[13px] font-semibold leading-none text-content">
              {pairLabel}
              {venueDescription && <span className="block mt-1 text-[11px] font-normal text-content-secondary">{venueDescription}</span>}
            </span>
            <MarketLeverageBadge
              maxLeverage={maxLeverage}
              isLoading={isLeverageLoading}
            />
          </div>
        </div>
      </TableCell>

      <TableCell className="w-[112px] px-2 py-0">
        <SkeletonContainer
          isLoading={!hasPrice}
          className="flex h-[40px] items-center"
          loaderClassName="h-3 w-20"
        >
          <span className="text-[12px] font-normal leading-none text-content tabular-nums">
            {priceF}
          </span>
        </SkeletonContainer>
      </TableCell>

      <TableCell className="w-[170px] px-2 py-0">
        <SkeletonContainer
          isLoading={!hasPrice}
          className="flex h-[40px] items-center"
          loaderClassName="h-3 w-24"
        >
          <span
            className={`text-[12px] font-normal leading-none tabular-nums whitespace-nowrap ${changeColorClass}`}
          >
            {changeValueF}
          </span>
        </SkeletonContainer>
      </TableCell>

      <TableCell className="w-[182px] px-2 py-0">
        <SkeletonContainer
          isLoading={!hasVolume}
          className="flex h-[40px] items-center"
          loaderClassName="h-3 w-32"
        >
          <span className="whitespace-nowrap text-[12px] font-normal leading-none text-content tabular-nums">
            {fullVolumeF}
          </span>
        </SkeletonContainer>
      </TableCell>
      {additionalCells}
    </>
  );
}

function SkeletonRow({ isMobile }: { isMobile: boolean }) {
  if (isMobile) {
    return (
      <TableRow className="h-[48px] border-b border-edge/40">
        <TableCell className="w-8 px-0 py-0" />
        <TableCell className="w-[128px] px-2 py-0">
          <Skeleton className="h-4 w-16" />
        </TableCell>
        <TableCell className="w-[78px] px-2 py-0">
          <Skeleton className="h-3 w-14" />
        </TableCell>
        <TableCell className="w-[70px] px-2 py-0">
          <Skeleton className="h-3 w-12" />
        </TableCell>
        <TableCell className="w-[76px] px-2 py-0">
          <Skeleton className="h-3 w-10" />
        </TableCell>
        <TableCell><Skeleton className="h-3 w-14" /></TableCell><TableCell><Skeleton className="h-3 w-14" /></TableCell>
      </TableRow>
    );
  }

  return (
    <TableRow className="h-[30px] border-b border-edge/40">
      <TableCell className="w-9 px-0 py-0" />
      <TableCell className="w-[220px] px-2 py-0">
        <div className="flex items-center">
          <Skeleton className="h-4 w-24" />
        </div>
      </TableCell>
      <TableCell className="w-[112px] px-2 py-0">
        <Skeleton className="h-3 w-20" />
      </TableCell>
      <TableCell className="w-[170px] px-2 py-0">
        <Skeleton className="h-3 w-24" />
      </TableCell>
      <TableCell className="w-[182px] px-2 py-0">
        <Skeleton className="h-3 w-20" />
      </TableCell>
      <TableCell><Skeleton className="h-3 w-14" /></TableCell><TableCell><Skeleton className="h-3 w-14" /></TableCell>
    </TableRow>
  );
}

function MarketsListContent({
  variant,
  selectedSymbol,
  selectedVenue,
  onSelectSymbol,
}: {
  variant: MarketListVariant;
  selectedSymbol: string;
  selectedVenue: Venue | null;
  onSelectSymbol: (symbol: string, venue?: Venue) => void;
}) {
  const { t } = useTranslation();
  const isMobile = variant === "mobile";

  const { data: markets, isLoading, isUnavailable } = useTradingMarkets();
  const showVenueLabels = markets.some(market => market.venue === "HYPERLIQUID");
  const venues = useMemo(
    () => (["BINANCE", "HYPERLIQUID"] as const).filter((venue) =>
      markets.some((market) => market.venue === venue),
    ),
    [markets],
  );
  const [browsingVenue, setBrowsingVenue] = useState<Venue | null>(selectedVenue);
  const activeVenue = browsingVenue && venues.includes(browsingVenue)
    ? browsingVenue
    : selectedVenue && venues.includes(selectedVenue)
      ? selectedVenue
      : venues[0] ?? null;
  const venueMarkets = useMemo(
    () => activeVenue ? markets.filter((market) => market.venue === activeVenue) : markets,
    [markets, activeVenue],
  );
  const prioritySymbols =
    partner.marketPreferences?.prioritySymbols ?? EMPTY_MARKET_PRIORITY_SYMBOLS;
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<MarketCategory>("All");
  const categoryData = useMarketCategories(activeVenue, category !== "All");
  const classifiedMarkets = activeVenue === "HYPERLIQUID"
    ? venueMarkets.filter((market) => !!market.venueSymbol && categoryData.hyperliquid?.has(market.venueSymbol)).length : 0;
  const isCategoryAvailable = (item: MarketCategory) => activeVenue !== "HYPERLIQUID" ||
    item === "All" ||
    (classifiedMarkets > 0 && (item === "Crypto" || item === "TradFi" || item === "Pre-IPO"));
  const activeCategory = isCategoryAvailable(category) ? category : "All";
  const [sort, setSort] = useState<AssetSortState>(() =>
    getDefaultAssetSort(prioritySymbols),
  );

  const handleSort = (key: AssetSortKey) => {
    setSort((prev) => {
      const direction =
        prev.key === key
          ? prev.direction === "desc"
            ? "asc"
            : "desc"
          : DEFAULT_ASSET_SORT_DIRECTIONS[key];

      return { key, direction };
    });
  };
  const getNextDirection = (key: AssetSortKey) => {
    if (sort.key !== key) return DEFAULT_ASSET_SORT_DIRECTIONS[key];
    return sort.direction === "desc" ? "asc" : "desc";
  };
  const tableSort = useMemo(
    () => ({ column: sort.key, direction: sort.direction }),
    [sort],
  );

  const rows = useMemo(() => venueMarkets.filter((m) =>
    `${m.symbol} ${m.venueSymbol ?? ""}`.toLowerCase().includes(search.toLowerCase()) &&
    matchesMarketCategory(m, activeCategory, categoryData.data, categoryData.observedAt, categoryData.hyperliquid),
  ), [venueMarkets, search, activeCategory, categoryData.data, categoryData.observedAt, categoryData.hyperliquid]);
  // Subscribe to the sorted order only: rows render their own live prices, so
  // the list re-renders when the order changes, not on every price tick.
  const selectOrder = useCallback((prices: Record<string, PriceData>) => {
    const rowPrices: Record<string, PriceData> = {};
    for (const m of rows) {
      const price = prices[m.venue ? `${m.venue}:${m.symbol}` : m.symbol];
      if (m.venue && price?.venueStatistics?.venueSymbol !== m.venueSymbol) continue;
      if (price) rowPrices[tradingMarketKey(m)] = m.venue ? {
        ...price,
        fundingRate: isPriceStale(price) ? undefined : price.fundingRate,
        venueStatistics: { ...price.venueStatistics, openInterestNotional: isPriceStale(price) ? undefined : price.venueStatistics?.openInterestNotional },
        priceChangePercent: price.venueStatistics?.priceChangePercent ?? NaN,
        volume24h: price.venueStatistics?.quoteVolume24h ?? NaN,
      } : price;
    }
    const priorities = prioritySymbols.flatMap((symbol) => rows.filter((m) => m.symbol === symbol).map(tradingMarketKey));
    return sortAssetSymbols(rows.map(tradingMarketKey), rowPrices, sort, priorities);
  }, [rows, prioritySymbols, sort]);
  const { data: order = EMPTY_ORDER } = useVenuePriceSelector(selectOrder);
  const filtered = useMemo(() => {
    const keyed = new Map(rows.map((m) => [tradingMarketKey(m), m]));
    return order.flatMap((key) => { const market = keyed.get(key); return market ? [market] : []; });
  }, [order, rows]);

  const tableComponents = useMemo<TableComponents<TradingMarket>>(() => {
    const columnWidths = isMobile
      ? MOBILE_MARKET_COLUMN_WIDTHS
      : DESKTOP_MARKET_COLUMN_WIDTHS;
    const MarketTableRow = React.forwardRef<
      HTMLTableRowElement,
      MarketTableRowProps
    >(function MarketTableRow({ item, className, ...props }, ref) {
      const row = (
        <TableRow
          ref={ref}
          className={cn(
            isMobile ? "h-[48px]" : "h-[30px]",
            "cursor-pointer border-b border-edge/40 bg-base hover:bg-hover/80",
            item.symbol === selectedSymbol && (item.venue ?? null) === selectedVenue && "bg-hover/80",
            className,
          )}
          aria-label={`${item.symbol}${showVenueLabels && item.venue ? ` · ${venueLabel(item.venue)}` : ""}`}
          aria-selected={item.symbol === selectedSymbol && (item.venue ?? null) === selectedVenue}
          onClick={() => onSelectSymbol(item.symbol, item.venue)}
          {...props}
        />
      );

      if (isMobile) return <DrawerClose asChild>{row}</DrawerClose>;
      return <PopoverClose asChild>{row}</PopoverClose>;
    });

    return {
      Table: ({ style, children }) => (
        <Table containerProps={false}
          style={style}
          className={cn(
            "w-full max-w-full table-fixed border-separate border-spacing-0 text-[11px] tabular-nums",
            "[&_thead_th]:m-0 [&_thead_th]:py-0 [&_thead_tr]:h-[30px]",
            isMobile
              ? "[&_tbody_td]:h-[48px] [&_tbody_td]:py-0 [&_tbody_tr]:h-[48px]"
              : "[&_tbody_td]:h-[30px] [&_tbody_td]:py-0 [&_tbody_tr]:h-[30px]",
          )}
        >
          <colgroup>
            {columnWidths.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          {children}
        </Table>
      ),
      TableHead: React.forwardRef<
        HTMLTableSectionElement,
        React.HTMLAttributes<HTMLTableSectionElement>
      >(function MarketHead({ className, ...props }, ref) { return (
        <TableHeader ref={ref} className={className} {...props} />
      ); }),
      TableBody: React.forwardRef<
        HTMLTableSectionElement,
        React.HTMLAttributes<HTMLTableSectionElement>
      >(function MarketBody({ className, ...props }, ref) { return (
        <TableBody ref={ref} className={className} {...props} />
      ); }),
      TableRow: MarketTableRow,
    };
  }, [isMobile, onSelectSymbol, selectedSymbol, selectedVenue, showVenueLabels]);

  const fixedHeaderContent = () => {
    if (isMobile) {
      return (
        <TableRow className={MARKET_HEADER_ROW_CLASS}>
          <TableHead className="w-8 px-0" />
          {MOBILE_MARKET_HEADER_COLUMNS.map((column) => (
            <MarketSortableHead
              key={column.column}
              {...column}
              sort={tableSort}
              onSort={handleSort}
              getNextDirection={getNextDirection}
            />
          ))}
        </TableRow>
      );
    }

    return (
      <TableRow className={MARKET_HEADER_ROW_CLASS}>
        <TableHead className="w-9 px-0" />
        {DESKTOP_MARKET_HEADER_COLUMNS.map((column) => (
          <MarketSortableHead
            key={column.column}
            {...column}
            sort={tableSort}
            onSort={handleSort}
            getNextDirection={getNextDirection}
          />
        ))}
      </TableRow>
    );
  };

  return (
    <div className="h-full flex flex-col bg-base">
      {venues.length > 1 && (
        <div className="shrink-0 border-b border-edge px-3 py-3">
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wide text-content-muted">{t("Venue")}</div>
          <div role="group" aria-label={t("Choose trading venue")} className="flex flex-wrap items-center gap-2">
            {venues.map((venue) => (
              <Button unstyled
                key={venue}
                type="button"
                aria-pressed={activeVenue === venue}
                onClick={() => {
                  if (activeVenue === venue) return;
                  setBrowsingVenue(venue);
                  setSearch("");
                  setCategory("All");
                }}
                className={cn(
                  "relative inline-flex min-h-10 items-center justify-center gap-1.5 overflow-hidden rounded-md border px-3 text-[12px] font-semibold motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-content focus-visible:transition-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-center after:bg-accent-primary after:content-[''] motion-safe:after:transition-[transform,opacity] motion-safe:after:duration-150 motion-safe:after:ease-in-out focus-visible:after:transition-none",
                  activeVenue === venue
                    ? "border-content/30 bg-content/[0.08] text-content after:scale-x-100 after:opacity-100"
                    : "border-edge text-content/70 after:scale-x-75 after:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-hover/60 [@media(hover:hover)_and_(pointer:fine)]:hover:text-content",
                )}
              >
                <VenueIcon venue={venue} className="h-4 w-4" />
                {venueLabel(venue)}
                <span className={cn(
                  "text-[11px] font-normal tabular-nums motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-in-out",
                  activeVenue === venue ? "text-content/60" : "text-content-muted",
                )}>
                  {markets.filter((market) => market.venue === venue).length}
                </span>
              </Button>
            ))}
            {["Lighter", "dYdX"].map((venue) => (
              <Button unstyled
                key={venue}
                type="button"
                disabled
                aria-label={`${venue} ${t("Coming soon")}`}
                className="inline-flex min-h-10 cursor-not-allowed items-center gap-1.5 rounded-md border border-dashed border-edge/70 px-2.5 text-[12px] font-medium text-content-muted"
              >
                <Image unoptimized width={14} height={14} src={`/venue-logos/${venue === "Lighter" ? "lighter" : "dydx"}.svg`} alt="" className="h-3.5 w-3.5 object-contain opacity-50 grayscale" />
                {venue}
                <span aria-hidden="true" className="rounded-sm bg-hover/60 px-1 py-px text-[10px] font-medium">{t("Coming soon")}</span>
              </Button>
            ))}
          </div>
        </div>
      )}
      {/* Search */}
      <div className="px-3 py-2 border-b border-edge">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-content-muted"
          />
          <Input
            type="text"
            inputSize="sm"
            aria-label={showVenueLabels && activeVenue ? `${t("Search markets on")} ${venueLabel(activeVenue)}` : t("Search markets")}
            placeholder={showVenueLabels && activeVenue ? `${t("Search")} ${venueLabel(activeVenue)} ${t("markets...")}` : t("Search...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      <div role="group" aria-label={t("Market categories")} className="flex shrink-0 gap-1 overflow-x-auto border-b border-edge px-3 py-2">
        {MARKET_CATEGORIES.filter(isCategoryAvailable).map((item) => (
          <Button unstyled
            key={item}
            type="button"
            aria-pressed={activeCategory === item}
            onClick={() => setCategory(item)}
            className={cn(
              "min-h-9 shrink-0 rounded-md px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-content",
              activeCategory === item ? "bg-hover text-content" : "text-content-muted enabled:hover:bg-hover/60 enabled:hover:text-content",
            )}
          >
            {t(item)}
          </Button>
        ))}
      </div>

      {activeVenue === "HYPERLIQUID" && activeCategory !== "All" && classifiedMarkets < venueMarkets.length && (
        <div className="shrink-0 px-4 py-2 text-xs text-content-muted">
          {t("Some Hyperliquid markets may be missing from category results.")}
        </div>
      )}

      {/* Markets list */}
      <div className="min-h-0 flex-1 overflow-x-auto">
        {isUnavailable ? <TradingServiceError /> : categoryData.isError ? (
          <div role="status" className="px-4 py-12 text-center text-sm text-content-secondary">
            {t("Market category data unavailable for this venue")}
          </div>
        ) : isLoading || categoryData.isLoading ? (
          <Table containerProps={false}
            className={cn(
              "w-full max-w-full table-fixed border-separate border-spacing-0 text-[11px] tabular-nums",
              "[&_thead_th]:m-0 [&_thead_th]:py-0 [&_thead_tr]:h-[30px]",
            )}
          >
            <colgroup>
              {(isMobile
                ? MOBILE_MARKET_COLUMN_WIDTHS
                : DESKTOP_MARKET_COLUMN_WIDTHS
              ).map((width, i) => (
                <col key={i} style={{ width }} />
              ))}
            </colgroup>
            <TableBody>
              {Array.from({ length: 12 }, (_, i) => (
                <SkeletonRow key={i} isMobile={isMobile} />
              ))}
            </TableBody>
          </Table>
        ) : filtered.length === 0 ? (
          <div role="status" className="px-4 py-12 text-center text-sm text-content-secondary">
            {t("No markets found")}
          </div>
        ) : (
          <TableVirtuoso
            className="admin-scrollbar h-full w-full min-w-[900px] overflow-x-hidden overflow-y-auto"
            data={filtered}
            minOverscanItemCount={50}
            components={tableComponents}
            fixedHeaderContent={fixedHeaderContent}
            itemContent={(_, market) => (
              <MarketRowCells market={market} isMobile={isMobile} />
            )}
            computeItemKey={(_, market) => tradingMarketKey(market)}
            increaseViewportBy={160}
            style={{ height: "100%" }}
          />
        )}
      </div>
    </div>
  );
}

function AssetTickerContent({
  symbol,
  venue,
}: {
  symbol: string;
  venue: Venue | null;
}) {
  const { data: markets } = useTradingMarkets();
  const market = markets.find((entry) => entry.symbol === symbol && entry.venue === venue);
  const displaySymbol = venue === "BINANCE" && market?.baseAsset && market.quoteAsset
    ? `${market.baseAsset}-${market.quoteAsset}`
    : venue ? marketDisplaySymbol({ symbol, venue, venueSymbol: market?.venueSymbol })
    : getSymbolWithoutQuoteAsset(symbol);

  return (
    <div className="flex min-w-0 items-center gap-2">
      <TokenLogo
        symbol={getDisplaySymbol(symbol)}
        className="h-6 w-6 shrink-0"
        fallbackClassName="text-xs"
      />
      <div className="flex min-w-0 flex-col items-start">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <span className="min-w-0 truncate text-[20px] font-semibold leading-none text-content">
              {displaySymbol}
            </span>
            <ChevronDown
              aria-hidden="true"
              size={22}
              className="shrink-0 text-content-muted transition-colors duration-200 ease-in-out group-hover:text-content-secondary motion-reduce:transition-none"
            />
          </div>
          <MaxLeverageBadge symbol={symbol} venue={venue} />
        </div>
        {venue && <span className="mt-1 text-[12px] text-content-secondary">{venueLabel(venue)}</span>}
      </div>
    </div>
  );
}

function AssetTicker({ symbol, venue }: { symbol: string; venue: Venue | null }) {
  const isMobile = useIsMobile();

  return (
    <div
      className={cn(
        "group flex min-w-0 items-center rounded px-0 transition-colors cursor-pointer",
        !isMobile ? "py-2.5" : "py-0",
      )}
    >
      <AssetTickerContent
        symbol={symbol}
        venue={venue}
      />
    </div>
  );
}

function useImmediateMarketSelection() {
  const { symbol: routeSymbol } = useTradeSymbol();
  const selectTradeSymbol = useSelectTradeSymbol();
  const selectedVenue = useOrderFormStore((state) => state.venue);
  const [pendingSelection, setPendingSelection] = useState<{
    source: string;
    target: string;
  } | null>(null);

  const selectedSymbol =
    pendingSelection && compareSymbols(routeSymbol, pendingSelection.source)
      ? pendingSelection.target
      : routeSymbol;

  useEffect(() => {
    if (
      !pendingSelection ||
      compareSymbols(routeSymbol, pendingSelection.source)
    ) {
      return;
    }

    const animationFrame = requestAnimationFrame(() => {
      setPendingSelection(null);
    });

    return () => cancelAnimationFrame(animationFrame);
  }, [pendingSelection, routeSymbol]);

  const onSelectSymbol = useCallback(
    (symbol: string, venue?: Venue) => {
      if (!compareSymbols(symbol, routeSymbol)) {
        setPendingSelection({ source: routeSymbol, target: symbol });
      }
      if (venue) selectTradeSymbol(symbol, venue); else selectTradeSymbol(symbol);
    },
    [routeSymbol, selectTradeSymbol],
  );

  return { onSelectSymbol, selectedSymbol, selectedVenue };
}

export function MobileMarketsList() {
  const { onSelectSymbol, selectedSymbol, selectedVenue } = useImmediateMarketSelection();

  return (
    <Drawer>
      <DrawerTrigger aria-label="Markets">
        <AssetTicker symbol={selectedSymbol} venue={selectedVenue} />
      </DrawerTrigger>
      <DrawerContent
        showHandle={false}
        aria-describedby={undefined}
        className="h-[100dvh] rounded-none pt-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DrawerTitle className="sr-only">Markets</DrawerTitle>
        <div className="flex h-10 shrink-0 items-center justify-end bg-base px-3 pt-2">
          <DrawerClose asChild>
            <Button unstyled
              type="button"
              aria-label="Close markets"
              className="p-1.5 text-content-muted transition-colors hover:text-content"
            >
              <X size={20} />
            </Button>
          </DrawerClose>
        </div>
        <div className="min-h-0 flex-1">
          <MarketsListContent
            variant="mobile"
            selectedSymbol={selectedSymbol}
            selectedVenue={selectedVenue}
            onSelectSymbol={onSelectSymbol}
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function DesktopMarketsList() {
  const { onSelectSymbol, selectedSymbol, selectedVenue } = useImmediateMarketSelection();

  return (
    <Popover>
      <PopoverTrigger aria-label="Markets">
        <AssetTicker symbol={selectedSymbol} venue={selectedVenue} />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="w-[980px] max-w-[calc(100vw-24px)] overflow-hidden p-0 duration-200 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-top-1"
        style={{
          height: "calc(var(--radix-popover-content-available-height) - 20px)",
        }}
      >
        <MarketsListContent
          variant="desktop"
          selectedSymbol={selectedSymbol}
            selectedVenue={selectedVenue}
          onSelectSymbol={onSelectSymbol}
        />
      </PopoverContent>
    </Popover>
  );
}

function MaxLeverageBadge({ symbol, venue }: { symbol: string; venue: Venue | null }) {
  const { maxLeverage, isLoading } = useSymbolConfig(symbol, venue ?? undefined);
  const isMobile = useIsMobile();
  const leverage = normalizeLeverageBadgeValue(maxLeverage);

  return (
    <SkeletonContainer
      isLoading={isLoading && leverage === undefined}
      className={cn("h-[18px] shrink-0", isMobile ? "w-8" : "w-10")}
      loaderClassName="h-[18px] w-full rounded"
    >
      <span
        className={cn(
          "flex h-[18px] w-full shrink-0 items-center justify-center text-[11px] font-semibold text-content-secondary",
          isMobile ? "" : "bg-up/10 px-1.5 py-0.5 rounded",
        )}
      >
        {leverage !== undefined ? `${leverage}x` : "--"}
      </span>
    </SkeletonContainer>
  );
}

export function MarketsList() {
  const isMobile = useIsMobile();

  return (
    <div className="flex min-w-0 items-center gap-2 group">
      {isMobile ? <MobileMarketsList /> : <DesktopMarketsList />}
    </div>
  );
}
