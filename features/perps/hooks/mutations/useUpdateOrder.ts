import { useAffiliateGate } from "@/features/perps/hooks/useAffiliateGate";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Order, OrderResponse } from "@/features/perps/types";
import { useCancelOrder } from "./useCancelOrder";
import {
  type CreateOrderInput,
  getSubmitOrderErrorMessage,
  useSubmitOrder,
} from "./useSubmitOrder";
import { useOnOrdersChangeCallback } from "./useOnOrdersChangeCallback";
import { useOrderOperationsStore } from "@/features/perps/stores/orderOperationsStore";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useUserAccount } from "../useUserAccount";

interface UpdateOrderInput {
  orderId: string;
  input: CreateOrderInput;
  onSuccess?: (response: OrderResponse) => void;
}

export function preserveMultiVenueBracketOnParentReplacement(
  input: CreateOrderInput,
  orderId: string,
  orders: Order[],
): CreateOrderInput {
  if (!input.market || input.bracket || !input.replacement) return input;
  const parent = orders.find(
    (order) => order.orderId === orderId && order.attachedRole === "ENTRY" && !!order.bracketGroupId,
  );
  if (!parent) return input;
  const children = orders.filter(
    (order) =>
      order.bracketGroupId === parent.bracketGroupId &&
      order.parentOrderId === parent.orderId &&
      order.venue === input.market?.venue &&
      order.venueSymbol === input.market?.venueSymbol,
  );
  const leg = (role: "TAKE_PROFIT" | "STOP_LOSS") => {
    const order = children.find((candidate) => candidate.attachedRole === role);
    if (!order) return undefined;
    return {
      orderType: order.orderType,
      // Order and CreateOrderInput prices are both exact 1e18.
      stopPrice: order.stopPrice,
      price: order.price > 0n ? order.price : undefined,
      timeInForce: order.timeInForce,
    };
  };
  const takeProfit = leg("TAKE_PROFIT");
  const stopLoss = leg("STOP_LOSS");
  if (!takeProfit && !stopLoss) {
    throw new Error("Bracket exits are missing; refresh orders before modifying the parent");
  }
  return { ...input, bracket: { takeProfit, stopLoss } };
}

export function useUpdateOrder() {
  const { t } = useTranslation();
  const { mutateAsync: cancelOrder } = useCancelOrder();
  const ensureAffiliate = useAffiliateGate();
  const { mutateAsync: submitOrder } = useSubmitOrder();
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const beginOrderReplacement = useOrderOperationsStore(
    (state) => state.beginOrderReplacement,
  );
  const endOrderReplacement = useOrderOperationsStore(
    (state) => state.endOrderReplacement,
  );
  const { data: userAccount } = useUserAccount();

  return useMutation({
    mutationFn: async ({ orderId, input, onSuccess }: UpdateOrderInput) => {
      const toastId = toast.loading(t("Modify request submitted"));
      beginOrderReplacement();

      try {
        const effectiveInput = preserveMultiVenueBracketOnParentReplacement(
          input,
          orderId,
          userAccount?.orders ?? [],
        );
        if (!effectiveInput.replacement) {
          if (!effectiveInput.reduceOnly && !effectiveInput.closePosition) await ensureAffiliate();
          await cancelOrder({
            orderId,
            silent: true,
            refetchOnSuccess: false,
          });
        }
        const response = await submitOrder({
          input: effectiveInput,
        });
        await refetchOrders();
        toast.success(t("Modified order"), { id: toastId, duration: 4000 });
        onSuccess?.(response);
        return response;
      } catch (error) {
        try {
          await refetchOrders();
        } catch (refetchError) {
          console.error(refetchError);
        }
        toast.error(t("Modify failed"), {
          id: toastId,
          description: getSubmitOrderErrorMessage(error, t),
          duration: 6000,
        });
        throw error;
      } finally {
        endOrderReplacement();
      }
    },
  });
}
