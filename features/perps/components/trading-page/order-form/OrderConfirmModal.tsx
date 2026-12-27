import { useCallback, useMemo, useState } from "react";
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
  toScaledQuantityWithStep,
} from "@/features/perps/utils/formatting";
import { useUserPreferencesStore } from "@/features/perps/stores/userPreferencesStore";
import { useSubmitFormOrder } from "@/features/perps/hooks/mutations/useSubmitFormOrder";
import { LiquidationPriceRow } from "../../LiquidationPriceRow";
import { getReduceOnlyMaxQuantity } from "@/features/perps/utils/orderSizing";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { useSymbolConfig } from "@/features/perps/hooks/useSymbolConfig";
import { partner } from "@/features/perps/config/partners";

function ConfirmRow({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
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

function SubmitButton({ onOpenConfirm }: { onOpenConfirm: () => void }) {
  const { t } = useTranslation();
  const { skipOpenOrderConfirm: skipConfirm } = useUserPreferencesStore();
  const { data: userData } = useUserAccount();
  const {
    side,
    uiOrderType,
    price,
    closePosition,
    takeProfitEnabled,
    stopLossEnabled,
  } = useOrderFormStore();
  const { symbol, market } = useTradeSymbol();
  const symbolConfig = useSymbolConfig(symbol);
  const { mutate: submitOrder, isPending: isSubmitting } = useSubmitFormOrder();
  const hasNoBalance = userData?.hasNoBalance;
  const buyButtonVariant = partner.featureFlags?.themedOrderButtons
    ? "themedTradeLong"
    : "tradeLong";
  const { marginInfo, effectiveReduceOnly } = useFormMarginInfo();
  const { skipRiskEngine } = useOrderFormStore();
  const reduceOnlyMaxQuantity = useMemo(
    () => getReduceOnlyMaxQuantity(userData?.positions ?? [], symbol, side),
    [userData?.positions, symbol, side],
  );
  let requestedQuantity: bigint;
  try {
    requestedQuantity = toScaledQuantityWithStep(
      marginInfo.derivedQuantity || "0",
      symbolConfig?.stepSize,
      market?.quantityPrecision ?? 3,
    );
  } catch {
    requestedQuantity = 0n;
  }
  const {
    reduceOnlyUnavailable,
    isOppositeCloseOnly,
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
    (effectiveReduceOnly || closePosition);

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

  const isDisabled = useMemo(
    () =>
      isSubmitting ||
      attachedTpSlUnavailable ||
      reduceOnlyUnavailable ||
      hasNoBalance ||
      missingLimitPrice ||
      !marginInfo.hasValidQuantity ||
      exceedsBuyingPower,
    [
      attachedTpSlUnavailable,
      exceedsBuyingPower,
      hasNoBalance,
      isSubmitting,
      marginInfo.hasValidQuantity,
      missingLimitPrice,
      reduceOnlyUnavailable,
    ],
  );
  const text = useMemo(() => {
    if (attachedTpSlUnavailable) return t("TP/SL unavailable");
    if (reduceOnlyUnavailable) return t("No Position To Reduce");
    if (hasNoBalance) return t("Not Enough Margin");
    if (amountTooSmall) return t("Amount Too Small");
    if (exceedsBuyingPower) return t("Exceeds Buying Power");
    return t("Place Order");
  }, [
    attachedTpSlUnavailable,
    reduceOnlyUnavailable,
    hasNoBalance,
    amountTooSmall,
    exceedsBuyingPower,
    t,
  ]);

  return (
    <AuthGuardButton
      className="w-full"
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
            onOpenConfirm();
          }
        }}
      >
        {text}
      </Button>
    </AuthGuardButton>
  );
}

export function OrderConfirmModal() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { side, uiOrderType, price } = useOrderFormStore();
  const { symbol, market } = useTradeSymbol();
  const { mutate: submitOrder, isPending: isSubmitting } = useSubmitFormOrder();
  const precision = market?.quantityPrecision;
  const { marginInfo, liquidationEstimate } = useFormMarginInfo();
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
      <SubmitButton onOpenConfirm={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">
              {t("Confirm Order")}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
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
              <LiquidationPriceRow
                liquidationPrice={liquidationEstimate?.liquidationPrice}
              />
            </div>
            <div className="flex flex-col gap-2">
              <NoGasMessage />

              <DontShowAgainCheckbox />
            </div>

            <Button
              variant={side === "BUY" ? "tradeLong" : "tradeShort"}
              isLoading={isSubmitting}
              disabled={isSubmitting}
              className="order-submit-button w-full py-3 font-bold text-[14px]"
              onClick={handleConfirm}
            >
              {buttonLabel}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
