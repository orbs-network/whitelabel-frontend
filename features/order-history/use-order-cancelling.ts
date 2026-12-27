"use client";

import { useIsMutating } from "@tanstack/react-query";
import { OrderStatus } from "@orbs-network/spot-ui";
import { spotKeys } from "@/lib/spot/queries";
import { useSpotPartner } from "@/lib/hooks/use-spot-partner";
import { useSpotApiUrl } from "@/lib/hooks/use-spot-api-url";
import type { HistoryOrder } from "@/lib/spot/order-tokens";

/** Cancellation stays pending through the write and its history refresh. */
export function useOrderCancelling(order: HistoryOrder) {
  const { partner } = useSpotPartner();
  const selectedApiUrl = useSpotApiUrl();
  const apiUrl = order.apiUrl ?? selectedApiUrl;
  const pending = useIsMutating({
    mutationKey: spotKeys.cancellation(partner, order.chainId, order.maker, order.historyKey, apiUrl),
    exact: true,
  });
  return order.status === OrderStatus.Open && pending > 0;
}
