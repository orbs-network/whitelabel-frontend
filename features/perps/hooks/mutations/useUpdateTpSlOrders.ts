import { useMutation } from "@tanstack/react-query";
import type { Order, OrderResponse, OrderSide, Position } from "@/features/perps/types";
import { toDomainTickPrice } from "@/features/perps/utils/formatting";
import { ACTIVE_ORDER_STATUSES } from "@/features/perps/config/constants";
import { getFullCloseTpSlOrdersToReplace } from "@/features/perps/components/bottom-tabs/ClosePositionModals/utils";
import type {
  CreateOrderInput,
  OrderReplacementInput,
} from "./useSubmitOrder";
import { useCancelOrder } from "./useCancelOrder";
import { getSubmitOrderErrorMessage, useSubmitOrder } from "./useSubmitOrder";
import { useUserAccount } from "../useUserAccount";
import { toast } from "sonner";
import { useOnOrdersChangeCallback } from "./useOnOrdersChangeCallback";
import { useOrderOperationsStore } from "@/features/perps/stores/orderOperationsStore";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { marketIDFromOrder, marketIDFromPosition } from "@/features/perps/utils/venueMarkets";

interface UpdateTpSlOrdersInput {
  position: Position;
  configureAmount: boolean;
  sizePercent: number;
  closeQuantity: bigint;
  hasTp: boolean;
  tpPrice: string;
  hasSl: boolean;
  slPrice: string;
  limitPrice: boolean;
  tpLimitPrice: string;
  slLimitPrice: string;
  existingTpOrder?: Order;
  existingSlOrder?: Order;
  lockExistingFullPosition?: boolean;
  pricePrecision: number;
  onSuccess: () => void;
}

function getCloseSide(position: Position): OrderSide {
  return position.quantity > 0n ? "SELL" : "BUY";
}

type TpSlRole = "take-profit" | "stop-loss";

/**
 * The failure toast text for a TP/SL update: which leg failed and the
 * backend's reason, plus a note when the other leg was already set, so a
 * half-protected position is not mistaken for an unchanged one.
 */
export function describeTpSlFailure(
  failedRole: TpSlRole | undefined,
  placedRoles: TpSlRole[],
  reason: string,
  t: (value: string) => string,
) {
  const label =
    failedRole === "take-profit"
      ? t("Take profit not set")
      : failedRole === "stop-loss"
        ? t("Stop loss not set")
        : undefined;
  const placed = placedRoles
    .filter((role) => role !== failedRole)
    .map((role) =>
      t(role === "take-profit" ? "The take profit was set." : "The stop loss was set."),
    );
  return [label ? `${label}: ${reason}` : reason, ...placed].join(" ");
}

const TP_LIMIT_ORDER_TYPES = new Set(["TAKE_PROFIT", "TAKE_PROFIT_LIMIT"]);
const SL_LIMIT_ORDER_TYPES = new Set(["STOP", "STOP_LOSS_LIMIT"]);

function isActiveOrder(order: Order | undefined): order is Order {
  return !!order && ACTIVE_ORDER_STATUSES.has(order.status);
}

function hasPositivePrice(price: string) {
  return !!price && parseFloat(price) > 0;
}

function isLimitOrder(role: TpSlRole, order: Order) {
  if (order.price <= 0n) return false;
  return role === "take-profit"
    ? TP_LIMIT_ORDER_TYPES.has(order.orderType)
    : SL_LIMIT_ORDER_TYPES.has(order.orderType);
}

function buildDesiredTpSlOrder({
  role,
  position,
  closeSide,
  quantity,
  isFullClose,
  enabled,
  triggerPrice,
  limitPriceEnabled,
  limitPrice,
  pricePrecision,
}: {
  role: TpSlRole;
  position: Position;
  closeSide: OrderSide;
  quantity: bigint;
  isFullClose: boolean;
  enabled: boolean;
  triggerPrice: string;
  limitPriceEnabled: boolean;
  limitPrice: string;
  pricePrecision: number;
}): CreateOrderInput | undefined {
  if (!enabled || !hasPositivePrice(triggerPrice)) return undefined;

  const useLimit = limitPriceEnabled && hasPositivePrice(limitPrice);
  return {
    symbol: position.symbol,
    market: marketIDFromPosition(position),
    orderType:
      role === "take-profit"
        ? useLimit
          ? "TAKE_PROFIT_LIMIT"
          : "TAKE_PROFIT_MARKET"
        : useLimit
          ? "STOP_LOSS_LIMIT"
          : "STOP_MARKET",
    side: closeSide,
    quantity,
    stopPrice: toDomainTickPrice(triggerPrice, pricePrecision),
    ...(useLimit && {
      price: toDomainTickPrice(limitPrice, pricePrecision),
    }),
    closePosition: isFullClose,
    reduceOnly: !isFullClose,
  };
}

function orderMatchesDesiredTpSl(
  role: TpSlRole,
  order: Order | undefined,
  desired: CreateOrderInput | undefined,
) {
  if (!desired) return !isActiveOrder(order);
  if (!isActiveOrder(order)) return false;

  const desiredStopPrice = desired.stopPrice ?? 0n;
  if (order.stopPrice !== desiredStopPrice) {
    return false;
  }

  const desiredIsLimit = desired.price !== undefined && desired.price > 0n;
  if (isLimitOrder(role, order) !== desiredIsLimit) return false;
  if (desiredIsLimit && order.price !== desired.price) {
    return false;
  }

  const desiredClosePosition = !!desired.closePosition;
  const desiredReduceOnly = !!desired.reduceOnly;
  if (order.closePosition !== desiredClosePosition) return false;
  if (order.reduceOnly !== desiredReduceOnly) return false;

  if (!desiredClosePosition && order.quantity !== desired.quantity) {
    return false;
  }

  return true;
}

function addOrderOnce(orders: Order[], order: Order | undefined) {
  if (!order || !isActiveOrder(order)) return orders;
  if (orders.some((item) => item.orderId === order.orderId)) return orders;
  return [...orders, order];
}

function isFixedSizeTpSlOrder(order: Order | undefined): order is Order {
  return !!order && order.reduceOnly && !order.closePosition;
}

function isAttachedFixedSizeTpSlOrder(order: Order | undefined): order is Order {
  return (
    isFixedSizeTpSlOrder(order) &&
    !!order.parentOrderId &&
    !!order.bracketGroupId &&
    !!order.attachedRole
  );
}

// The replaced order's own identity travels with the intent: the embedded
// cancel signature commits to the clientOrderId and market of the order being
// replaced, not to those of the new order.
// Schema-v2 TEE forbids atomic replacement of an attached exit without a fresh
// signed parent bracket (matching editOrderUtils.ts), including migrated
// legacy-v1 attached TP/SL orders that still carry numeric orderIds; those
// must cancel and recreate as a standalone stop order instead.
function replacementIntent(
  order: Order | undefined,
): OrderReplacementInput | undefined {
  if (!isAttachedFixedSizeTpSlOrder(order)) return undefined;
  if (order.venue) return undefined;
  if (!/^\d+$/.test(order.orderId)) return undefined;
  if (BigInt(order.orderId) <= 0n) return undefined;
  return {
    orderId: order.orderId,
    clientOrderId: order.clientOrderId,
    market: marketIDFromOrder(order),
  };
}

export function buildTpSlLegUpdate({
  role,
  position,
  closeSide,
  quantity,
  isFullClose,
  enabled,
  triggerPrice,
  limitPriceEnabled,
  limitPrice,
  pricePrecision,
  existingOrder,
  orders,
  lockExistingFullPosition = false,
}: {
  role: TpSlRole;
  position: Position;
  closeSide: OrderSide;
  quantity: bigint;
  isFullClose: boolean;
  enabled: boolean;
  triggerPrice: string;
  limitPriceEnabled: boolean;
  limitPrice: string;
  pricePrecision: number;
  existingOrder?: Order;
  orders: Order[];
  lockExistingFullPosition?: boolean;
}): {
  ordersToCancel: Order[];
  orderToSubmit?: CreateOrderInput;
  replacement?: OrderReplacementInput;
} {
  if (
    lockExistingFullPosition &&
    isActiveOrder(existingOrder) &&
    existingOrder.closePosition
  ) {
    return enabled
      ? { ordersToCancel: [] }
      : { ordersToCancel: [existingOrder] };
  }

  const preserveExistingFixedSize =
    isFullClose && isFixedSizeTpSlOrder(existingOrder);
  const effectiveQuantity = preserveExistingFixedSize
    ? existingOrder.quantity
    : quantity;
  const effectiveIsFullClose = preserveExistingFixedSize ? false : isFullClose;

  const orderToSubmit = buildDesiredTpSlOrder({
    role,
    position,
    closeSide,
    quantity: effectiveQuantity,
    isFullClose: effectiveIsFullClose,
    enabled,
    triggerPrice,
    limitPriceEnabled,
    limitPrice,
    pricePrecision,
  });

  if (orderMatchesDesiredTpSl(role, existingOrder, orderToSubmit)) {
    return { ordersToCancel: [] };
  }

  const replacement = orderToSubmit
    ? replacementIntent(existingOrder)
    : undefined;
  if (replacement) {
    return {
      ordersToCancel: [],
      orderToSubmit,
      replacement,
    };
  }

  const fullCloseOrdersToReplace = getFullCloseTpSlOrdersToReplace(
    orders,
    position.symbol,
    closeSide,
    role,
    position.venue,
  );
  const ordersToCancel = isFullClose
    ? addOrderOnce(fullCloseOrdersToReplace, existingOrder)
    : existingOrder && isActiveOrder(existingOrder)
      ? [existingOrder]
      : [];

  return { ordersToCancel, orderToSubmit };
}

export function useUpdateTpSlOrders() {
  const { t } = useTranslation();
  const { mutateAsync: submitOrder } = useSubmitOrder();
  const { mutateAsync: cancelOrder } = useCancelOrder();
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const { data: userAccount } = useUserAccount();
  const beginOrderReplacement = useOrderOperationsStore(
    (state) => state.beginOrderReplacement,
  );
  const endOrderReplacement = useOrderOperationsStore(
    (state) => state.endOrderReplacement,
  );

  return useMutation({
    mutationFn: async ({
      position,
      configureAmount,
      closeQuantity,
      hasTp,
      tpPrice,
      hasSl,
      slPrice,
      limitPrice,
      tpLimitPrice,
      slLimitPrice,
      existingTpOrder,
      existingSlOrder,
      lockExistingFullPosition,
      pricePrecision,
      onSuccess,
    }: UpdateTpSlOrdersInput) => {
      const absQtyBigint =
        position.quantity > 0n ? position.quantity : -position.quantity;
      const closeSide = getCloseSide(position);
      const isFullClose = !configureAmount;
      const quantity = isFullClose ? absQtyBigint : closeQuantity;
      const orders = userAccount?.orders ?? [];

      const updates = [
        {
          role: "take-profit" as const,
          ...buildTpSlLegUpdate({
            role: "take-profit",
            position,
            closeSide,
            quantity,
            isFullClose,
            enabled: hasTp,
            triggerPrice: tpPrice,
            limitPriceEnabled: limitPrice,
            limitPrice: tpLimitPrice,
            pricePrecision,
            existingOrder: existingTpOrder,
            orders,
            lockExistingFullPosition,
          }),
        },
        {
          role: "stop-loss" as const,
          ...buildTpSlLegUpdate({
            role: "stop-loss",
            position,
            closeSide,
            quantity,
            isFullClose,
            enabled: hasSl,
            triggerPrice: slPrice,
            limitPriceEnabled: limitPrice,
            limitPrice: slLimitPrice,
            pricePrecision,
            existingOrder: existingSlOrder,
            orders,
            lockExistingFullPosition,
          }),
        },
      ];

      const toastId = toast.loading(t("Modify request submitted"));
      const submittedOrders: Array<{
        role: TpSlRole;
        response: OrderResponse;
      }> = [];
      let currentRole: TpSlRole | undefined;
      const hasCancellations = updates.some(
        (update) => update.ordersToCancel.length > 0,
      );
      if (hasCancellations) {
        beginOrderReplacement();
      }

      try {
        for (const update of updates) {
          currentRole = update.role;
          for (const order of update.ordersToCancel) {
            await cancelOrder({
              orderId: order.orderId,
              silent: true,
              refetchOnSuccess: false,
            });
          }
          if (update.orderToSubmit) {
            const response = await submitOrder({
              input: {
                ...update.orderToSubmit,
                replacement: update.replacement,
              },
            });
            submittedOrders.push({ role: update.role, response });
          }
        }
        currentRole = undefined;
        await refetchOrders();
        toast.success(t("Modified order"), {
          id: toastId,
          duration: 3000,
        });
        onSuccess();
        return { submittedOrders };
      } catch (error) {
        console.error(error);
        try {
          await refetchOrders();
        } catch (refetchError) {
          console.error(refetchError);
        }
        toast.error(t("Modify failed"), {
          id: toastId,
          description: describeTpSlFailure(
            currentRole,
            submittedOrders.map((order) => order.role),
            getSubmitOrderErrorMessage(error, t),
            t,
          ),
          duration: 8000,
        });
        throw error;
      } finally {
        if (hasCancellations) {
          endOrderReplacement();
        }
      }
    },
  });
}
