import { useCallback, useEffect, useMemo, useRef } from "react";
import BN from "perps-bignumber";
import { useOrderFormStore } from "../../../stores/orderFormStore";
import { useFormMarginInfo } from "@/features/perps/hooks/order-form/useFormMarginInfo";
import { useAccountSymbolLeverage, useUserAccount } from "@/features/perps/hooks/useUserAccount";
import {
  calculateMarginPercentFromSize,
  calculateReduceOnlyPercentFromSize,
  deriveReduceOnlySizeValue,
  deriveSizeValueFromMarginPercent,
  formatMinimumOrderSize,
  getReduceOnlyMaxQuantity,
  minimumOrderQuantity,
} from "@/features/perps/utils/orderSizing";
import { SizeInput } from "@/features/perps/components/size-input";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { venueLabel } from "@/features/perps/hooks/useTradingMarkets";

export function OrderSizeInput() {
  const {
    marginPercent,
    setSizeFromInput,
    setSizeFromSlider,
    sizeValue,
    sizeUnit,
    setSizeUnit,
    reduceOnly,
    uiOrderType,
    side,
    venue,
    sizeSource,
    marketResetKey,
  } = useOrderFormStore();
  const { symbol } = useTradeSymbol();
  const { leverage } = useAccountSymbolLeverage(symbol, venue);
  const { data: userAccount } = useUserAccount();
  const {
    availableBalance,
    rawAvailableBalance,
    useStandaloneReserveBudget,
    selectedOrderPrice,
    currentPrice,
    feeRateBps,
    orderSizingBrackets,
    orderSizingStepSize,
    orderSizingQuantityPrecision: precision,
    orderSizingMinNotional,
    orderSizingPrices,
    orderSizingTeeConfig,
    marginInfo,
  } = useFormMarginInfo();

  const baseAsset = useMemo(() => symbol.replace("USDT", ""), [symbol]);
  const reduceOnlyMaxQuantity = useMemo(
    () => getReduceOnlyMaxQuantity(userAccount?.positions ?? [], symbol, side, venue ?? undefined),
    [userAccount?.positions, symbol, side, venue],
  );
  const hasReduceOnlyMax = reduceOnly && reduceOnlyMaxQuantity > 0n;

  const sizingOptions = useMemo(
    () => ({
      feeRateBps,
      orderType: uiOrderType,
      side,
      markPrice: currentPrice,
      mmBrackets: orderSizingBrackets,
      stepSize: orderSizingStepSize,
      symbol,
      venue: venue ?? undefined,
      positions: userAccount?.positions ?? [],
      pendingOrders: userAccount?.orders ?? [],
      prices: orderSizingPrices,
      leveragePreferences: userAccount?.leveragePreferences ?? {},
      teeConfig: orderSizingTeeConfig,
    }),
    [
      feeRateBps,
      uiOrderType,
      side,
      currentPrice,
      orderSizingBrackets,
      orderSizingStepSize,
      symbol,
      venue,
      userAccount?.positions,
      userAccount?.orders,
      userAccount?.leveragePreferences,
      orderSizingPrices,
      orderSizingTeeConfig,
    ],
  );

  const deriveReduceOnlyValue = useCallback(
    (pct: number, unit = sizeUnit) =>
      deriveReduceOnlySizeValue({
        marginPercent: pct,
        maxQuantity: reduceOnlyMaxQuantity,
        selectedOrderPrice,
        sizeUnit: unit,
        quantityPrecision: precision,
      }),
    [precision, reduceOnlyMaxQuantity, selectedOrderPrice, sizeUnit],
  );

  const deriveMarginPercentFromInput = useCallback(
    (inputValue: string) =>
      calculateMarginPercentFromSize({
        inputValue,
        sizeUnit,
        selectedOrderPrice: parseFloat(selectedOrderPrice),
        leverage,
        availableBalance: parseFloat(rawAvailableBalance),
        sizingAvailableBalance: availableBalance,
        useStandaloneReserveBudget,
        quantityPrecision: precision,
        ...sizingOptions,
      }),
    [
      sizeUnit,
      selectedOrderPrice,
      leverage,
      rawAvailableBalance,
      availableBalance,
      useStandaloneReserveBudget,
      sizingOptions,
      precision,
    ],
  );

  const deriveValueFromMarginPercent = useCallback(
    (pct: number, unit = sizeUnit) =>
      deriveSizeValueFromMarginPercent({
        availableBalance: rawAvailableBalance,
        sizingAvailableBalance: availableBalance,
        useStandaloneReserveBudget,
        marginPercent: pct,
        selectedOrderPrice,
        leverage,
        quantityPrecision: precision,
        sizeUnit: unit,
        ...sizingOptions,
      }),
    [
      availableBalance,
      rawAvailableBalance,
      useStandaloneReserveBudget,
      selectedOrderPrice,
      leverage,
      precision,
      sizeUnit,
      sizingOptions,
    ],
  );

  const sizeRepriceKey = useMemo(
    () =>
      [
        symbol,
        side,
        uiOrderType,
        sizeUnit,
        selectedOrderPrice,
        leverage,
        rawAvailableBalance,
        availableBalance,
        useStandaloneReserveBudget ? "standalone" : "delta",
        feeRateBps ?? "",
        currentPrice,
        orderSizingStepSize ?? "",
        precision,
      ].join("|"),
    [
      availableBalance,
      currentPrice,
      feeRateBps,
      leverage,
      orderSizingStepSize,
      precision,
      rawAvailableBalance,
      selectedOrderPrice,
      side,
      sizeUnit,
      symbol,
      uiOrderType,
      useStandaloneReserveBudget,
    ],
  );
  const prevSizeRepriceKeyRef = useRef<string | null>(null);
  const prevReduceOnlyRef = useRef(reduceOnly);
  const previousNormalSizeRef = useRef<{
    marginPercent: number;
    sizeValue: string;
  } | null>(null);
  const reduceOnlySizeEditedRef = useRef(false);
  const marketResetKeyRef = useRef(marketResetKey);
  // The market changed and the store already emptied the draft (MV-15). An
  // effect of a render made before that reset still holds the old market's
  // size and would write it back, so the effects below skip such renders, and
  // nothing remembered for the old market (the size kept while Reduce Only
  // was ticked) may come back on this one (MV-20).
  useEffect(() => {
    if (marketResetKeyRef.current === marketResetKey) return;
    marketResetKeyRef.current = marketResetKey;
    prevSizeRepriceKeyRef.current = null;
    previousNormalSizeRef.current = null;
    reduceOnlySizeEditedRef.current = false;
  }, [marketResetKey]);
  useEffect(() => {
    if (useOrderFormStore.getState().marketResetKey !== marketResetKey) return;
    const previousKey = prevSizeRepriceKeyRef.current;
    prevSizeRepriceKeyRef.current = sizeRepriceKey;
    const sizingContextChanged =
      previousKey !== null && previousKey !== sizeRepriceKey;

    if (
      sizeSource === "slider" &&
      !reduceOnly &&
      marginPercent > 0 &&
      (sizingContextChanged || !sizeValue)
    ) {
      const nextValue = deriveValueFromMarginPercent(marginPercent);
      if (nextValue !== sizeValue) {
        setSizeFromSlider(nextValue, marginPercent);
      }
      return;
    }

    const shouldDeriveSeededInputPercent =
      sizeSource === "input" && !!sizeValue && marginPercent <= 0;
    if (
      (previousKey === null || previousKey === sizeRepriceKey) &&
      !shouldDeriveSeededInputPercent
    ) {
      return;
    }

    if (!sizeValue || reduceOnly || sizeSource !== "input") return;

    const newPct = deriveMarginPercentFromInput(sizeValue);

    if (Math.abs(newPct - marginPercent) > 0.000001) {
      setSizeFromInput(sizeValue, newPct);
    }
  }, [
    availableBalance,
    deriveMarginPercentFromInput,
    deriveValueFromMarginPercent,
    marginPercent,
    marketResetKey,
    reduceOnly,
    setSizeFromInput,
    setSizeFromSlider,
    sizeRepriceKey,
    sizeValue,
    sizeSource,
  ]);

  useEffect(() => {
    if (useOrderFormStore.getState().marketResetKey !== marketResetKey) return;
    const wasReduceOnly = prevReduceOnlyRef.current;
    prevReduceOnlyRef.current = reduceOnly;

    if (!reduceOnly) {
      if (wasReduceOnly) {
        const wasReduceOnlySizeEdited = reduceOnlySizeEditedRef.current;
        reduceOnlySizeEditedRef.current = false;
        const previousNormalSize = previousNormalSizeRef.current;
        previousNormalSizeRef.current = null;
        const previousNormalSizeWasEmpty =
          previousNormalSize &&
          previousNormalSize.sizeValue.trim() === "" &&
          previousNormalSize.marginPercent <= 0;
        const shouldUseEditedReduceOnlySize =
          wasReduceOnlySizeEdited &&
          previousNormalSizeWasEmpty &&
          sizeValue.trim() !== "";

        if (previousNormalSize && !shouldUseEditedReduceOnlySize) {
          if (
            previousNormalSize.sizeValue !== sizeValue ||
            previousNormalSize.marginPercent !== marginPercent
          ) {
            setSizeFromInput(
              previousNormalSize.sizeValue,
              previousNormalSize.marginPercent,
            );
          }
          return;
        }

        const nextPercent = sizeValue
          ? deriveMarginPercentFromInput(sizeValue)
          : 0;
        if (nextPercent !== marginPercent) {
          setSizeFromInput(sizeValue, nextPercent);
        }
      }
      return;
    }

    if (!wasReduceOnly) {
      previousNormalSizeRef.current = { marginPercent, sizeValue };
      reduceOnlySizeEditedRef.current = false;
    }

    if (!hasReduceOnlyMax) {
      if (sizeValue || marginPercent !== 0) {
        setSizeFromInput("", 0);
      }
      return;
    }

    if (sizeSource === "input" && sizeValue && marginPercent <= 0) {
      const pct = calculateReduceOnlyPercentFromSize({
        inputValue: sizeValue,
        sizeUnit,
        selectedOrderPrice: parseFloat(selectedOrderPrice),
        maxQuantity: reduceOnlyMaxQuantity,
      });
      const value = pct >= 100 ? deriveReduceOnlyValue(100) : sizeValue;
      if (value !== sizeValue || pct !== marginPercent) {
        setSizeFromInput(value, pct);
        return;
      }
    }

    const nextPercent = wasReduceOnly
      ? Math.min(Math.max(marginPercent, 0), 100)
      : 100;
    const nextValue = deriveReduceOnlyValue(nextPercent);
    if (nextValue !== sizeValue || nextPercent !== marginPercent) {
      setSizeFromInput(nextValue, nextPercent);
    }
  }, [
    deriveReduceOnlyValue,
    deriveMarginPercentFromInput,
    hasReduceOnlyMax,
    marginPercent,
    marketResetKey,
    reduceOnly,
    reduceOnlyMaxQuantity,
    setSizeFromInput,
    selectedOrderPrice,
    sizeValue,
    sizeSource,
    sizeUnit,
  ]);

  const handleInputChange = useCallback(
    (rawValue: string) => {
      if (!rawValue || rawValue.trim() === "") {
        setSizeFromInput("", 0);
        return;
      }

      if (reduceOnly) {
        reduceOnlySizeEditedRef.current = true;
        const pct = calculateReduceOnlyPercentFromSize({
          inputValue: rawValue,
          sizeUnit,
          selectedOrderPrice: parseFloat(selectedOrderPrice),
          maxQuantity: reduceOnlyMaxQuantity,
        });
        const value = pct >= 100 ? deriveReduceOnlyValue(100) : rawValue;
        setSizeFromInput(value, pct);
        return;
      }

      const pct = deriveMarginPercentFromInput(rawValue);
      setSizeFromInput(rawValue, pct);
    },
    [
      deriveMarginPercentFromInput,
      deriveReduceOnlyValue,
      reduceOnly,
      reduceOnlyMaxQuantity,
      selectedOrderPrice,
      setSizeFromInput,
      sizeUnit,
    ],
  );

  const handlePercentChange = useCallback(
    (pct: number) => {
      if (reduceOnly) {
        reduceOnlySizeEditedRef.current = true;
        const nextPercent = Math.min(Math.max(pct, 0), 100);
        setSizeFromInput(deriveReduceOnlyValue(nextPercent), nextPercent);
        return;
      }

      const value = deriveValueFromMarginPercent(pct);
      setSizeFromSlider(value, pct);
    },
    [
      reduceOnly,
      deriveReduceOnlyValue,
      deriveValueFromMarginPercent,
      setSizeFromInput,
      setSizeFromSlider,
    ],
  );

  const handleUnitChange = useCallback(
    (unit: "asset" | "usd") => {
      setSizeUnit(unit);
      if (reduceOnly) {
        const nextPercent = Math.min(Math.max(marginPercent, 0), 100);
        setSizeFromInput(deriveReduceOnlyValue(nextPercent, unit), nextPercent);
        return;
      }

      const value = deriveValueFromMarginPercent(marginPercent, unit);
      setSizeFromInput(value, marginPercent);
    },
    [
      marginPercent,
      setSizeUnit,
      setSizeFromInput,
      reduceOnly,
      deriveReduceOnlyValue,
      deriveValueFromMarginPercent,
    ],
  );

  const minimumHint = useMemo(() => {
    if (reduceOnly || !venue || venue === "BINANCE" || !orderSizingMinNotional || sizeValue.trim() === "") return undefined;
    const notional = BN(marginInfo.notionalValue || 0);
    if (notional.isFinite() && notional.gte(orderSizingMinNotional)) return undefined;
    const minimum = minimumOrderQuantity({
      minNotional: orderSizingMinNotional,
      stepSize: orderSizingStepSize,
      quantityPrecision: precision,
      price: selectedOrderPrice,
    });
    const minSize = minimum ? ` (${formatMinimumOrderSize(minimum, selectedOrderPrice, "asset", precision)} ${baseAsset})` : "";
    return `Minimum order on ${venueLabel(venue)}: $${BN(orderSizingMinNotional).toFormat()}${minSize}`;
  }, [baseAsset, marginInfo.notionalValue, orderSizingMinNotional, orderSizingStepSize, precision, reduceOnly, selectedOrderPrice, sizeValue, venue]);

  return (
    <>
    <SizeInput
      decimalScale={precision}
      value={sizeValue}
      percent={marginPercent}
      onPercentChange={handlePercentChange}
      onInputChange={handleInputChange}
      baseAsset={baseAsset}
      sizeUnit={sizeUnit}
      onSizeUnitChange={handleUnitChange}
      counterpartPrice={selectedOrderPrice}
      className={minimumHint ? "mb-1" : "mb-2"}
    />
    {minimumHint && (
      <p role="note" className="mb-2 whitespace-normal break-words text-xs text-warning">{minimumHint}</p>
    )}
    </>
  );
}
