"use client";

import { useTranslations } from "@/lib/use-translations";
import { OrderStatus, type Order } from "@orbs-network/spot-ui";
import { useOrderCancelling } from "@/lib/spot/use-order-cancelling";
import { getOrderStatusTitle } from "./format";

export function OrderStatusLabel({ order }: { order: Order }) {
  const t = useTranslations();
  const isCancelling = useOrderCancelling(order);
  return (
    <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5">
      {t(isCancelling ? "Cancelling…" : order.status === OrderStatus.Open && order.fills.length > 0 ? "Partially filled" : order.status === OrderStatus.Completed ? "Filled" : getOrderStatusTitle(order.status))}
    </span>
  );
}
