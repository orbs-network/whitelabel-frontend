import { formatFunding, formatScaled } from "@/features/perps/components/bottom-tabs/utils";
import {
  resolvePositionLeverage,
  calculatePositionNotional,
  calculatePositionInitialMargin,
  DEFAULT_TRADING_FEE_RATE_BPS,
  resolveFeeRateBps,
} from "@/features/perps/lib/margin";
import { getDisplaySymbol, calculatePositionPnL, compareSymbols } from "@/features/perps/lib/utils";
import { isPriceStale } from "@/features/perps/utils/priceFreshness";
import { useVenuePrice } from "./useVenuePrices";
import { useTeeConfig } from "./useTeeConfig";
import { useAccountSymbolLeverage, useUserAccount } from "./useUserAccount";
import type { Position } from "@/features/perps/types";
import { useMemo } from "react";
import {
  selectPositionExitOrders,
  selectPositionDisplayExitOrders,
} from "@/features/perps/lib/positionExitOrders";
import { useTradeSymbol } from "./useSelectTradeSymbol";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { useMarketAdjustment, useUnpricedSymbols } from "./useSymbolAdjustment";
import { isSymbolUnpriced } from "@/features/perps/lib/symbolAdjustment";

const EMPTY_RESULT = {
  markPrice: undefined as number | undefined,
  isLong: false,
  absQuantity: 0n,
  pnl: null as ReturnType<typeof calculatePositionPnL> | null,
  funding: formatFunding(0n),
  symbolShort: "",
  leverage: 1,
  positionValue: 0,
  marginDisplay: "$0.00",
  raw: undefined,
  takeProfitOrder: undefined,
  stopLossOrder: undefined,
  displayExitOrders: { takeProfit: { count: 0, partial: false }, stopLoss: { count: 0, partial: false } } as ReturnType<typeof selectPositionDisplayExitOrders>,
  isPriceUnavailable: false,
  adjustment: undefined as ReturnType<typeof useMarketAdjustment>,
};

export function usePosition(position: Position | undefined | null) {
  const userAccount = useUserAccount().data;
  const orders = userAccount?.orders;
  const feeTier = userAccount?.feeTier;

  const livePriceData = useVenuePrice(position?.symbol, position?.venue);
  // T-012: no live price for a market without a usable one (stale feed, or a
  // split in progress: post-split price against pre-split quantity).
  const unpriced = useUnpricedSymbols();
  const isPriceUnavailable = !!position && (isSymbolUnpriced(unpriced, position.symbol) || isPriceStale(livePriceData));
  const priceData = isPriceUnavailable ? undefined : livePriceData;
  const adjustment = useMarketAdjustment(position?.symbol);
  const leverageOverride = useAccountSymbolLeverage(
    position?.symbol ?? "",
    position?.venue,
  ).leverage;

  const { data: teeConfig } = useTeeConfig();
  return useMemo(() => {
    if (!position) {
      return EMPTY_RESULT;
    }

    const markPrice = priceData?.markPrice ?? priceData?.price;
    const isLong = position.quantity > 0n;
    const absQuantity =
      position.quantity > 0n ? position.quantity : -position.quantity;
    const funding = formatFunding(position.accumulatedFunding);
    const symbolShort = getDisplaySymbol(position.symbol);
    const leverage = resolvePositionLeverage(
      position.symbol,
      undefined,
      leverageOverride,
      teeConfig,
      position.venue,
    );
    const feeRateBps =
      resolveFeeRateBps(teeConfig, feeTier) ?? DEFAULT_TRADING_FEE_RATE_BPS;
    const pnl = markPrice
      ? calculatePositionPnL(position, markPrice, feeRateBps, leverage)
      : null;

    const positionNotional = calculatePositionNotional(position, markPrice);
    const positionValue = Number(positionNotional) / 1_000_000;
    const initialMargin = calculatePositionInitialMargin(
      position,
      leverage,
      markPrice,
    );
    const marginDisplay = markPrice ? formatScaled(initialMargin) : "-";
    const { takeProfitOrder, stopLossOrder } = selectPositionExitOrders(
      orders,
      position.symbol,
      position.venue,
    );

    return {
      displayExitOrders: selectPositionDisplayExitOrders(orders, position),
      markPrice,
      isLong,
      absQuantity,
      pnl,
      funding,
      symbolShort,
      leverage,
      positionValue,
      marginDisplay,
      takeProfitOrder,
      stopLossOrder,
      raw: position,
      isPriceUnavailable,
      adjustment,
    };
  }, [
    adjustment,
    isPriceUnavailable,
    feeTier,
    leverageOverride,
    orders,
    position,
    priceData?.markPrice,
    priceData?.price,
    teeConfig,
  ]);
}

export const useCurrentPosition = () => {
  const userAccount = useUserAccount().data;
  const { symbol } = useTradeSymbol();
  const venue = useOrderFormStore((state) => state.venue);
  const rawPosition = useMemo(
    () =>
      userAccount?.positions.find(
        (p) =>
          compareSymbols(p.symbol, symbol) &&
          (!venue || p.venue === venue) &&
          p.quantity !== 0n,
      ) ?? null,
    [symbol, userAccount?.positions, venue],
  );

  return usePosition(rawPosition);
};
