import { getCollateralSymbol } from "@/features/perps/utils/collateralDisplay";
import { getSymbolAdjustmentErrorDescription } from "@/features/perps/lib/symbolAdjustment";
import { useCallback, useMemo, useState } from "react";
import BN from "perps-bignumber";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { NumericField } from "@/components/ui/numeric-field";
import { AuthGuardButton } from "@/features/perps/components/AuthGuardButton";
import { Button } from "@/components/ui/button";
import { useCancelOrder } from "@/features/perps/hooks/mutations/useCancelOrder";
import {
  getSubmitOrderErrorMessage,
  getSubmitOrderErrorTitle,
  useSubmitOrder,
} from "@/features/perps/hooks/mutations/useSubmitOrder";
import { useSubmitOrderSuccessTitle } from "@/features/perps/hooks/useFormatFillMessage";
import { marketIDFromPosition } from "@/features/perps/utils/venueMarkets";
import { useVenuePrice } from "@/features/perps/hooks/useVenuePrices";
import { useSymbolOrderBook } from "@/features/perps/hooks/useOrderBook";
import {
  domainPriceNotional,
  formatNumber,
  toDomainPrice,
} from "@/features/perps/utils/formatting";
import { buildLimitCloseOrderInput } from "./limitCloseOrder";
import { useMarket } from "@/features/perps/hooks/useMarkets";
import type { Position } from "@/features/perps/types";
import { CloseSizeInput } from "./CloseSizeInput";
import {
  getBaseAsset,
  getFullCloseLimitOrdersToReplace,
  resolveCloseParams,
} from "./utils";
import { useUserAccount } from "@/features/perps/hooks/useUserAccount";
import { toast } from "sonner";
import { useOnOrdersChangeCallback } from "@/features/perps/hooks/mutations/useOnOrdersChangeCallback";
import { useMutation } from "@tanstack/react-query";
import { useOrderOperationsStore } from "@/features/perps/stores/orderOperationsStore";
import { HIDDEN_PNL_TEXT } from "@/features/perps/lib/pnlPrivacy";
import { useUserPreferencesStore } from "@/features/perps/stores/userPreferencesStore";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

export function LimitCloseModal({
  position,
  isLong,
  absQuantity,
  onClose,
  isOpen,
}: {
  position: Position;
  isLong: boolean;
  absQuantity: BN;
  onClose: () => void;
  isOpen: boolean;
}) {
  const { t } = useTranslation();
  const orders = useUserAccount().data?.orders;
  const { mutateAsync: submitOrder } = useSubmitOrder();
  const showOrderResult = useSubmitOrderSuccessTitle(position.symbol);
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const { mutateAsync: cancelOrder, isPending: isCancelling } =
    useCancelOrder();
  const beginOrderReplacement = useOrderOperationsStore(
    (state) => state.beginOrderReplacement,
  );
  const endOrderReplacement = useOrderOperationsStore(
    (state) => state.endOrderReplacement,
  );
  const hidePnl = useUserPreferencesStore((state) => state.hidePnl);
  const { data: orderBook } = useSymbolOrderBook(position.symbol, position.venue);
  const priceData = useVenuePrice(position.symbol, position.venue);
  const market = useMarket(position.symbol);
  const [price, setPrice] = useState("");
  const [sizePercent, setSizePercent] = useState(100);
  const [typedQuantity, setTypedQuantity] = useState<bigint | undefined>();
  // Every opening starts from a fresh form (empty price, 100 % size): nothing
  // typed in an earlier opening may decide what this one signs.
  const [opening, setOpening] = useState({ isOpen, count: 0 });
  if (opening.isOpen !== isOpen) {
    setOpening({ isOpen, count: opening.count + (isOpen ? 1 : 0) });
    if (isOpen) {
      setPrice("");
      setSizePercent(100);
      setTypedQuantity(undefined);
    }
  }

  const markPrice = priceData?.price ?? 0;
  const baseAsset = useMemo(() => getBaseAsset(position.symbol), [position.symbol]);
  const qtyPrecision = market?.quantityPrecision ?? 8;
  const pricePrecision = market?.pricePrecision ?? 2;

  const closeParams = useMemo(
    () => resolveCloseParams(absQuantity, sizePercent, qtyPrecision, typedQuantity),
    [absQuantity, sizePercent, qtyPrecision, typedQuantity],
  );

  const hasValidPrice = useMemo(() => {
    const parsedPrice = parseFloat(price);
    return price !== "" && Number.isFinite(parsedPrice) && parsedPrice > 0;
  }, [price]);
  const replacementOrders = useMemo(
    () =>
      closeParams.isFullClose
        ? getFullCloseLimitOrdersToReplace(
            orders ?? [],
            position.symbol,
            isLong ? "SELL" : "BUY",
            position.venue,
          )
        : [],
    [closeParams.isFullClose, orders, position.symbol, position.venue, isLong],
  );

  const estimatedPnl = useMemo(() => {
    if (!hasValidPrice || !closeParams.isValid) return null;
    // Exact 1e18 prices; the PnL is a 1e6 USDC amount.
    const closePrice = toDomainPrice(price);
    const priceDiff = isLong
      ? closePrice - position.entryPrice
      : position.entryPrice - closePrice;
    return domainPriceNotional(closeParams.quantity, priceDiff);
  }, [
    hasValidPrice,
    price,
    closeParams.isValid,
    closeParams.quantity,
    isLong,
    position.entryPrice,
  ]);

  const handleMid = useCallback(() => {
    if (orderBook?.midPrice) {
      setPrice(orderBook.midPrice.toFixed(pricePrecision));
    }
  }, [orderBook, pricePrecision]);

  const { mutateAsync: handleConfirm, isPending: isSubmitting } = useMutation({
    mutationFn: async () => {
      if (!hasValidPrice || !closeParams.isValid) return;
      const input = {
        ...buildLimitCloseOrderInput({
          position,
          isLong,
          quantity: closeParams.quantity,
          price,
          pricePrecision,
          isFullClose: closeParams.isFullClose,
        }),
        market: marketIDFromPosition(position),
      };
      const toastId = toast.loading(t("Order submitted"));
      const hasReplacements = replacementOrders.length > 0;
      if (hasReplacements) {
        beginOrderReplacement();
      }

      try {
        for (const order of replacementOrders) {
          await cancelOrder({
            orderId: order.orderId,
            silent: true,
            refetchOnSuccess: false,
          });
        }
        const response = await submitOrder({ input });
        await refetchOrders();
        toast.success(showOrderResult(response, input), { id: toastId, duration: 4000 });
        onClose();
      } catch (error) {
        if (hasReplacements) {
          try {
            await refetchOrders();
          } catch (refetchError) {
            console.error(refetchError);
          }
        }
        toast.error(getSubmitOrderErrorTitle(input, t, error), {
          id: toastId,
          description: getSymbolAdjustmentErrorDescription(error, t) ?? getSubmitOrderErrorMessage(error, t),
          duration: 6000,
        });
      } finally {
        if (hasReplacements) {
          endOrderReplacement();
        }
      }
    },
  });

  const isPending = isSubmitting || isCancelling;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-center">
            {t("Limit Close")}
          </DialogTitle>
          <DialogDescription className="text-center text-content-muted text-sm">
            {t(
              "This will send an order to close your position at the limit price.",
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 p-5 pb-0">
          <NumericField
            value={price}
            onValueChange={(v) => setPrice(v.value)}
            decimalScale={pricePrecision}
            className="text-right pl-2 flex-1"
            placeholder=""
            startContent={t("Price ({{collateralSymbol}})", { collateralSymbol: getCollateralSymbol() })}
            endContent={
              <Button unstyled
                onClick={handleMid}
                className="text-[12px] font-medium text-accent-primary hover:text-accent-primary/80 transition-colors"
              >
                {t("Mid")}
              </Button>
            }
          />

          <CloseSizeInput
            key={opening.count}
            absQuantity={absQuantity}
            markPrice={markPrice}
            baseAsset={baseAsset}
            onValueChange={(_v, pct, typed) => {
              setSizePercent(pct);
              setTypedQuantity(typed);
            }}
          />

          {estimatedPnl !== null && (
            <div className="text-[13px] text-content text-center py-1">
              {t("Estimated closed PnL (without fees):")}{" "}
              <span className={hidePnl ? "text-content-muted" : estimatedPnl >= 0n ? "text-up" : "text-down"}>
                {hidePnl
                  ? HIDDEN_PNL_TEXT
                  : formatNumber(estimatedPnl, {
                      scaled: "price",
                      decimalScale: 2,
                      prefix: "$",
                    })}
              </span>
            </div>
          )}

          <div className="pt-4">
            <AuthGuardButton className="w-full">
              <Button
                type="button"
                onClick={() => handleConfirm()}
                disabled={isPending || !hasValidPrice || !closeParams.isValid}
                isLoading={isPending}
                className="w-full py-2.5 font-bold"
              >
                {t(
                  closeParams.exceedsPosition
                    ? "Amount exceeds position size"
                    : "Limit Close",
                )}
              </Button>
            </AuthGuardButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
