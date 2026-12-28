import { useCallback, useMemo, useState, type ReactNode } from "react";
import BN from "perps-bignumber";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AuthGuardButton } from "../../AuthGuardButton";

import { SkipConfirmCheckbox } from "@/features/perps/components/skip-confirm-checkbox";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { useFormMarginInfo } from "@/features/perps/hooks/order-form/useFormMarginInfo";
import { useUserAccount } from "@/features/perps/hooks/useUserAccount";
import { getDisplaySymbol } from "@/features/perps/lib/utils";
import {
  formatNumber,
  formatUSD,
  toScaledQuantityWithStep,
} from "@/features/perps/utils/formatting";
import { useUserPreferencesStore } from "@/features/perps/stores/userPreferencesStore";
import { useSubmitFormOrder } from "@/features/perps/hooks/mutations/useSubmitFormOrder";
import { LiquidationPriceRow } from "../../LiquidationPriceRow";
import { getReduceOnlyMaxQuantity } from "@/features/perps/utils/orderSizing";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { useMultiVenueCapabilities } from "@/features/perps/hooks/useMultiVenueCapabilities";
import { useMarketAdjustment } from "@/features/perps/hooks/useSymbolAdjustment";
import { isOrderBlockedByAdjustment } from "@/features/perps/lib/symbolAdjustment";
import { partner } from "@/features/perps/config/partners";
import { orderFailureReason } from "@/features/perps/utils/orderFailureReason";
import { VenueIdentity } from "./VenueIdentity";
import { venueLabel } from "@/features/perps/hooks/useTradingMarkets";

function ConfirmRow({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: ReactNode;
  valueClassName?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between text-[13px]">
      <span className="text-content-muted">{t(label)}</span>
      <span className={valueClassName ?? "text-content font-semibold"}>
        {value}
      </span>
    </div>
  );
}

const NoGasMessage = () => {
  const { t } = useTranslation();
  return (
    <p className="text-[13px] text-content-muted">
      {t(
        "You pay no gas. The order will be confirmed within a few seconds.",
      )}
    </p>
  );
};

const DontShowAgainCheckbox = () => {
  const {
    skipOpenOrderConfirm: skipConfirm,
    setSkipOpenOrderConfirm: setSkipConfirm,
  } = useUserPreferencesStore();
  return (
    <SkipConfirmCheckbox
      checked={skipConfirm}
      onCheckedChange={setSkipConfirm}
    />
  );
};

function useOrderButton(isSubmitting: boolean) {
  const { t } = useTranslation();
  const { data: userData } = useUserAccount();
  const {
    side,
    venue,
    uiOrderType,
    price,
    closePosition,
    takeProfitEnabled,
    stopLossEnabled,
  } = useOrderFormStore();
  const { symbol } = useTradeSymbol();
  const multiVenue = useMultiVenueCapabilities(symbol, venue);
  const hasNoBalance = userData?.hasNoBalance;
  const buyButtonVariant = partner.featureFlags?.themedOrderButtons
    ? "themedTradeLong"
    : "tradeLong";
  const {
    marginInfo,
    effectiveReduceOnly,
    orderSizingStepSize,
    orderSizingQuantityPrecision,
    orderSizingMinNotional,
  } = useFormMarginInfo();
  const { skipRiskEngine } = useOrderFormStore();
  const reduceOnlyMaxQuantity = useMemo(
    () => getReduceOnlyMaxQuantity(userData?.positions ?? [], symbol, side, venue ?? undefined),
    [userData?.positions, symbol, side, venue],
  );
  let requestedQuantity: bigint;
  try {
    requestedQuantity = toScaledQuantityWithStep(
      marginInfo.derivedQuantity || "0", orderSizingStepSize, orderSizingQuantityPrecision,
    );
  } catch {
    requestedQuantity = 0n;
  }
  const {
    reduceOnlyUnavailable,
    isOppositeCloseOnly,
    isOppositeLimitReduce,
    isFlipOrder,
    bypassMarginChecks,
  } = useMemo(() => {
    const nextReduceOnlyUnavailable =
      effectiveReduceOnly && reduceOnlyMaxQuantity <= 0n;
    const shouldCloseOppositeImmediately = uiOrderType !== "LIMIT";
    const hasOppositeLivePosition =
      !effectiveReduceOnly && !closePosition && reduceOnlyMaxQuantity > 0n;
    const isOppositeLimitReduce =
      uiOrderType === "LIMIT" &&
      hasOppositeLivePosition &&
      requestedQuantity <= reduceOnlyMaxQuantity;
    const nextIsOppositeCloseOnly =
      shouldCloseOppositeImmediately &&
      hasOppositeLivePosition &&
      requestedQuantity <= reduceOnlyMaxQuantity;
    return {
      reduceOnlyUnavailable: nextReduceOnlyUnavailable,
      isOppositeCloseOnly: nextIsOppositeCloseOnly,
      isOppositeLimitReduce,
      isFlipOrder:
        shouldCloseOppositeImmediately &&
        hasOppositeLivePosition &&
        requestedQuantity > reduceOnlyMaxQuantity,
      bypassMarginChecks:
        effectiveReduceOnly ||
        skipRiskEngine ||
        nextIsOppositeCloseOnly ||
        isOppositeLimitReduce,
    };
  }, [
    closePosition,
    effectiveReduceOnly,
    reduceOnlyMaxQuantity,
    requestedQuantity,
    skipRiskEngine,
    uiOrderType,
  ]);

  const hasPositiveNotional = useMemo(
    () => parseFloat(marginInfo.notionalValue) > 0,
    [marginInfo.notionalValue],
  );

  const exceedsBuyingPower =
    !bypassMarginChecks && !marginInfo.hasEnough && hasPositiveNotional;
  const attachedTpSlUnavailable =
    (takeProfitEnabled || stopLossEnabled) &&
    (effectiveReduceOnly || closePosition || (multiVenue.enabled && isOppositeCloseOnly));
  const selectedVenue = multiVenue.markets.find(
    (entry) => entry.market.venue === venue,
  );
  const venueUnavailable = multiVenue.enabled && !selectedVenue;
  const needsOpeningFunding = !effectiveReduceOnly && !closePosition && !isOppositeCloseOnly;
  const venueCloseOnly = needsOpeningFunding && !isOppositeLimitReduce && selectedVenue?.openEnabled === false;
  // An opposite limit order can still open exposure if the position closes before it fills.
  const syncingFunding = needsOpeningFunding && selectedVenue?.openEnabled === true &&
    (selectedVenue.fundingReady !== true || multiVenue.isError);
  // T-016: nothing while a split is in progress; only reducing orders in the
  // close-only window (an opposite-side order within the position closes it).
  const adjustment = useMarketAdjustment(symbol);
  const adjustmentBlocked = isOrderBlockedByAdjustment(
    adjustment,
    effectiveReduceOnly || closePosition || isOppositeCloseOnly,
  );

  const missingLimitPrice = useMemo(() => {
    const parsedLimitPrice = parseFloat(price);
    return (
      !isOppositeCloseOnly &&
      uiOrderType === "LIMIT" &&
      (!Number.isFinite(parsedLimitPrice) || parsedLimitPrice <= 0)
    );
  }, [isOppositeCloseOnly, price, uiOrderType]);
  const { marginPercent, sizeValue } = useOrderFormStore();
  const amountTooSmall = useMemo(
    () =>
      !marginInfo.hasValidQuantity &&
      (marginPercent > 0 || !!sizeValue) &&
      !hasNoBalance,
    [hasNoBalance, marginInfo.hasValidQuantity, marginPercent, sizeValue],
  );
  const belowVenueMinNotional = useMemo(() => {
    if (
      effectiveReduceOnly ||
      closePosition ||
      isOppositeCloseOnly ||
      isOppositeLimitReduce ||
      !orderSizingMinNotional ||
      !hasPositiveNotional
    ) {
      return false;
    }
    const notional = BN(marginInfo.notionalValue || 0);
    return notional.isFinite() && notional.lt(orderSizingMinNotional);
  }, [
    closePosition,
    effectiveReduceOnly,
    hasPositiveNotional,
    isOppositeCloseOnly,
    isOppositeLimitReduce,
    marginInfo.notionalValue,
    orderSizingMinNotional,
  ]);

  const isDisabled = useMemo(
    () =>
      isSubmitting ||
      venueUnavailable ||
      venueCloseOnly ||
      syncingFunding ||
      adjustmentBlocked ||
      attachedTpSlUnavailable ||
      reduceOnlyUnavailable ||
      hasNoBalance ||
      missingLimitPrice ||
      !marginInfo.hasValidQuantity ||
      belowVenueMinNotional ||
      exceedsBuyingPower,
    [
      adjustmentBlocked,
      attachedTpSlUnavailable,
      belowVenueMinNotional,
      exceedsBuyingPower,
      hasNoBalance,
      isSubmitting,
      venueUnavailable,
      venueCloseOnly,
      syncingFunding,
      marginInfo.hasValidQuantity,
      missingLimitPrice,
      reduceOnlyUnavailable,
    ],
  );
  const text = useMemo(() => {
    if (venueUnavailable) return t("Select Market");
    if (venueCloseOnly) return t("Venue Is Close Only");
    if (syncingFunding) return t("Syncing funding…");
    if (adjustmentBlocked) {
      return t(adjustment === "in_progress" ? "Contract Adjusting" : "Close Only");
    }
    if (attachedTpSlUnavailable) return t("TP/SL unavailable");
    if (reduceOnlyUnavailable) return t("No Position To Reduce");
    if (hasNoBalance) return t("Not Enough Margin");
    if (amountTooSmall || belowVenueMinNotional) return t("Amount Too Small");
    if (exceedsBuyingPower) return t("Exceeds Buying Power");
    return venue ? `${t("Place Order")} · ${venueLabel(venue)}` : t("Place Order");
  }, [
    adjustment,
    adjustmentBlocked,
    attachedTpSlUnavailable,
    belowVenueMinNotional,
    venueUnavailable,
    venueCloseOnly,
    syncingFunding,
    reduceOnlyUnavailable,
    hasNoBalance,
    amountTooSmall,
    exceedsBuyingPower,
    venue,
    t,
  ]);

  return { isDisabled, isFlipOrder, needsOpeningFunding, syncingFunding, text, buyButtonVariant } as const;
}

export function OrderConfirmModal() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { side, venue, uiOrderType, price, stopPrice, sizeValue, sizeSource, marginPercent } = useOrderFormStore();
  const { symbol } = useTradeSymbol();
  const { mutate, isPending: isSubmitting } = useSubmitFormOrder();
  const { isDisabled, isFlipOrder, needsOpeningFunding, syncingFunding, text, buyButtonVariant } = useOrderButton(isSubmitting);
  const { skipOpenOrderConfirm: skipConfirm } = useUserPreferencesStore();
  const marketKey = `${symbol}:${venue ?? ""}`;
  // The rejection box belongs to the inputs that were refused: any edit (side, tab, price, size) clears it,
  // so it does not linger and push the form out of its fixed-height box. Only the size field the user set
  // counts: the other one is re-derived as prices and balance move.
  const userSize = sizeSource === "input" ? sizeValue : marginPercent;
  const formKey = JSON.stringify([marketKey, side, uiOrderType, price, stopPrice, sizeSource, userSize]);
  const [failure, setFailure] = useState<{ marketKey: string; formKey: string; message: string }>();
  if (failure && (failure.marketKey !== marketKey || failure.formKey !== formKey)) setFailure(undefined);
  const submitOrder = useCallback(() => {
    if (isDisabled) return;
    setFailure(undefined);
    mutate(undefined, {
      onError: (error) => setFailure({ marketKey, formKey, message: orderFailureReason(error, t) }),
    });
  }, [isDisabled, mutate, marketKey, formKey, t]);
  const { marginInfo, liquidationEstimate, orderSizingQuantityPrecision: precision } = useFormMarginInfo();
  const notional = Number(marginInfo.notionalValue);
  const orderValue = Number.isFinite(notional) && notional > 0
    ? `$${formatUSD(notional)}`
    : t("N/A");
  const displaySymbol = useMemo(() => getDisplaySymbol(symbol), [symbol]);
  const sideLabel = useMemo(
    () => t(side === "BUY" ? "Long" : "Short"),
    [side, t],
  );
  const buttonLabel = useMemo(
    () => t(side === "BUY" ? "Buy / Long" : "Sell / Short"),
    [side, t],
  );

  const priceDisplay = useMemo(
    () =>
      uiOrderType === "LIMIT" && price ? `$${price}` : t("Market"),
    [price, t, uiOrderType],
  );
  const sizeDisplay = useMemo(
    () =>
      `${formatNumber(marginInfo.derivedQuantity || "0", {
        decimalScale: precision,
      })} ${displaySymbol}`,
    [displaySymbol, marginInfo.derivedQuantity, precision],
  );

  const handleConfirm = useCallback(() => {
    submitOrder();
    setOpen(false);
  }, [submitOrder, setOpen]);

  return (
    <>
      <AuthGuardButton
        className="w-full"
        canOpenPosition={needsOpeningFunding}
        connectOrEnableVariant="themed"
        variant={side === "BUY" ? buyButtonVariant : "tradeShort"}
      >
        <Button
          type="button"
          variant={side === "BUY" ? buyButtonVariant : "tradeShort"}
          disabled={isDisabled}
          isLoading={isSubmitting}
          className="order-submit-button w-full mt-5"
          onClick={() => {
            if (skipConfirm && !isFlipOrder) {
              submitOrder();
            } else {
              setOpen(true);
            }
          }}
        >
          {text}
        </Button>
      </AuthGuardButton>
      {failure?.marketKey === marketKey && (
        <div role="alert" className="mt-3 rounded border border-short/30 bg-short/5 p-3 text-sm text-short break-words">
          <p className="font-semibold">{t("Order failed")}</p>
          <p>{failure.message}</p>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl">
              {t("Confirm Order")}
            </DialogTitle>
          </DialogHeader>

          <div className="px-5 py-4 pb-0 space-y-5">
            <div className="space-y-2">
              <ConfirmRow
                label="Action"
                value={sideLabel}
                valueClassName={
                  side === "BUY"
                    ? "text-up font-semibold"
                    : "text-down font-semibold"
                }
              />
              <ConfirmRow
                label="Size"
                value={sizeDisplay}
              />
              <ConfirmRow label="Price" value={priceDisplay} />
              <ConfirmRow label="Order Value" value={orderValue} />
              {venue && <ConfirmRow label="Venue" value={<VenueIdentity venue={venue} />} />}
              <LiquidationPriceRow
                liquidationPrice={liquidationEstimate?.liquidationPrice}
              />
            </div>
            <div className="flex flex-col gap-3">
              <NoGasMessage />

              <DontShowAgainCheckbox />
            </div>

            <Button
              variant={side === "BUY" ? "tradeLong" : "tradeShort"}
              isLoading={isSubmitting}
              disabled={isDisabled}
              className="order-submit-button w-full py-3"
              onClick={handleConfirm}
            >
              {syncingFunding ? t("Syncing funding…") : buttonLabel}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
