import { batchFailureReason, failureReason } from "../../lib/failureReason";
import { cancelOrder, cancelOrderV2 } from "../../api/orders";
import { generateRequestId } from "../../api/client";
import { useAuthSession } from "../useAuthSession";
import { toast } from "sonner";
import { signCancel, signCancelOrderV2 } from "../../utils/signing";
import { useMutation } from "@tanstack/react-query";

import { useActiveAddress } from "@/features/perps/hooks/useActiveAddress";
import { useOnOrdersChangeCallback } from "./useOnOrdersChangeCallback";
import { useUserAccount } from "../useUserAccount";
import { ACTIVE_ORDER_STATUSES } from "@/features/perps/config/constants";
import { useOrderOperationsStore } from "@/features/perps/stores/orderOperationsStore";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useSupportedChainId } from "@/features/perps/hooks/useSupportedChainId";

export function useCancelOrder() {
  const { t } = useTranslation();
  const address = useActiveAddress();
  const sessionKey = useAuthSession().sessionKey;
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const { data: userAccount } = useUserAccount();
  const chainId = useSupportedChainId();

  return useMutation({
    mutationFn: async (
      input:
        | string
        | { orderId: string; silent?: boolean; refetchOnSuccess?: boolean },
    ) => {
      const orderId = typeof input === "string" ? input : input.orderId;
      const silent = typeof input === "string" ? false : !!input.silent;
      const refetchOnSuccess =
        typeof input === "string" ? true : input.refetchOnSuccess ?? true;

      if (!address || !sessionKey) {
        throw new Error("Sign in required");
      }
      if (!chainId) {
        throw new Error(t("Wallet chain is still loading"));
      }

      const order = userAccount?.orders.find((item) => item.orderId === orderId);

      const toastId = silent ? undefined : toast.loading(t("Cancel order"));
      const serverRequestId = generateRequestId();

      try {
        const timestamp = BigInt(Date.now());
        // A cache miss is not a legacy order. Falling through would sign a
        // venue-less legacy cancel (and BigInt() happily swallows a hex
        // protocol id), silently cancelling nothing or the wrong thing.
        if (!order) {
          throw new Error(
            t("Order could not be found; refresh and try again"),
          );
        }
        if (order.venue) {
          if (!order.clientOrderId || !order.venueSymbol) {
            throw new Error("Multi-venue order identity is incomplete");
          }
          const market = {
            venue: order.venue,
            symbol: order.symbol,
            venueSymbol: order.venueSymbol,
          };
          const signature = await signCancelOrderV2({
            sessionKey, chainId, user: address, orderId: order.orderId,
            clientOrderId: order.clientOrderId, market, timestamp,
          });

          const response = await cancelOrderV2({
            requestId: serverRequestId, user: address, orderId: order.orderId,
            clientOrderId: order.clientOrderId, market,
            timestamp: Number(timestamp), signature,
          });
          if (refetchOnSuccess) await refetchOrders();

          if (!silent) toast.success(t("Order cancelled"), { id: toastId, duration: 3000 });
          return response;
        }
        const signature = await signCancel({
          sessionKey,
          chainId,
          user: address,
          orderId: BigInt(orderId),
          timestamp,
        });



        const response = await cancelOrder({
          requestId: serverRequestId,
          orderId,
          timestamp: Number(timestamp),
          signature,
        });

        if (refetchOnSuccess) {
          await refetchOrders();
        }

        if (!silent) {
          toast.success(t("Order cancelled"), { id: toastId, duration: 3000 });
        }
        return response;
      } catch (err) {
        if (!silent) {
          toast.error(t("Cancel failed"), { description: failureReason(err), id: toastId, duration: 6000 });
        }
        throw err;
      }
    },
  });
}

export function useCancelAllOrders() {
  const { t } = useTranslation();
  const { mutateAsync: cancel } = useCancelOrder();
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const { data: userAccount } = useUserAccount();
  const beginOrderReplacement = useOrderOperationsStore(
    (state) => state.beginOrderReplacement,
  );
  const endOrderReplacement = useOrderOperationsStore(
    (state) => state.endOrderReplacement,
  );

  return useMutation({
    mutationFn: async ({ onSuccess }: { onSuccess: () => void }) => {
      const orders = userAccount?.orders ?? [];
      const activeOrders = orders.filter((order) =>
        ACTIVE_ORDER_STATUSES.has(order.status),
      );
      if (activeOrders.length === 0) return;

      const toastId = toast.loading(t("Cancel orders"));
      beginOrderReplacement();

      try {
        const results = await Promise.allSettled(
          activeOrders.map((order) =>
            cancel({
              orderId: order.orderId,
              silent: true,
              refetchOnSuccess: false,
            }),
          ),
        );
        const failed = results.filter((r) => r.status === "rejected").length;
        await refetchOrders();
        if (failed > 0) {
          toast.error(
            `${failed} ${t("order(s) failed to cancel")}`,
            {
              description: batchFailureReason(results),
              id: toastId,
              duration: 4000,
            },
          );
        } else {
          toast.success(t("All orders cancelled"), {
            id: toastId,
            duration: 3000,
          });
        }
        onSuccess();
      } finally {
        endOrderReplacement();
      }
    },
  });
}
