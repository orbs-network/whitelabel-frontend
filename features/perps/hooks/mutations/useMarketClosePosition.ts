import { useCallback } from "react";
import { toast } from "sonner";
import { getSymbolAdjustmentErrorDescription } from "@/features/perps/lib/symbolAdjustment";
import type { Position } from "@/features/perps/types";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useOrderOperationsStore } from "@/features/perps/stores/orderOperationsStore";
import { useUserAccount } from "../useUserAccount";
import { useCancelOrder } from "./useCancelOrder";
import { cancelOrdersSettled, getPositionTpSlOrders } from "./closeAllOrders";
import { useOnOrdersChangeCallback } from "./useOnOrdersChangeCallback";
import { useSubmitOrderSuccessTitle } from "../useFormatFillMessage";
import {
  getSubmitOrderErrorMessage,
  getSubmitOrderErrorTitle,
  useSubmitOrder,
  type CreateOrderInput,
} from "./useSubmitOrder";

/**
 * Market-closes (part of) one position and owns the toast for it.
 *
 * A full close of a venue-qualified (multi-venue) position first cancels the
 * position's TP/SL triggers on that venue market, so none is left behind
 * without a position. A TP/SL that cannot be
 * cancelled does not stop the close (closing must always stay possible); the
 * user is told to cancel it by hand. A partial close leaves the TP/SL alone.
 *
 * Resolves true when the close was accepted, false when it failed (the
 * failure toast, with the backend's reason, is already shown).
 */
export function useMarketClosePosition(position: Position) {
  const { t } = useTranslation();
  const { mutateAsync: submitOrder, isPending } = useSubmitOrder();
  const { mutateAsync: cancelOrder } = useCancelOrder();
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const orders = useUserAccount().data?.orders;
  const showOrderResult = useSubmitOrderSuccessTitle(position.symbol);
  const beginOrderReplacement = useOrderOperationsStore(
    (state) => state.beginOrderReplacement,
  );
  const endOrderReplacement = useOrderOperationsStore(
    (state) => state.endOrderReplacement,
  );

  const closePosition = useCallback(
    async (input: CreateOrderInput, loadingTitle: string) => {
      const toastId = toast.loading(loadingTitle);
      // Venue-qualified (multi-venue) positions only: on a legacy lane the
      // TEE removes a closed position's TP/SL itself.
      const tpSlOrders =
        input.closePosition && position.venue
          ? getPositionTpSlOrders(position, orders ?? [])
          : [];
      const hasTpSl = tpSlOrders.length > 0;
      let tpSlFailed = tpSlOrders.length;
      if (hasTpSl) beginOrderReplacement();
      try {
        if (hasTpSl) {
          tpSlFailed = (await cancelOrdersSettled(tpSlOrders, cancelOrder)).failed;
        }
        const response = await submitOrder({ input });
        await refetchOrders();
        toast.success(showOrderResult(response, input), { id: toastId, duration: 4000 });
        if (tpSlFailed > 0) {
          toast.warning(
            `${tpSlFailed} ${t("TP/SL order(s) could not be cancelled")}`,
            {
              description: t("Cancel them in Open Orders."),
              duration: 8000,
            },
          );
        }
        return true;
      } catch (error) {
        const reason =
          getSymbolAdjustmentErrorDescription(error, t) ??
          getSubmitOrderErrorMessage(error, t);
        const tpSlCancelled = tpSlOrders.length - tpSlFailed;
        if (hasTpSl) {
          try {
            await refetchOrders();
          } catch (refetchError) {
            console.error(refetchError);
          }
        }
        toast.error(getSubmitOrderErrorTitle(input, t, error), {
          id: toastId,
          description:
            tpSlCancelled > 0
              ? `${reason} ${t("The position's TP/SL orders were cancelled; set them again if you keep the position.")}`
              : reason,
          duration: 8000,
        });
        return false;
      } finally {
        if (hasTpSl) endOrderReplacement();
      }
    },
    [
      beginOrderReplacement,
      cancelOrder,
      endOrderReplacement,
      orders,
      position,
      refetchOrders,
      showOrderResult,
      submitOrder,
      t,
    ],
  );

  return { closePosition, isPending };
}
