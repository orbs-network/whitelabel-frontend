import type { Order, OrderStatus, Position } from "@/features/perps/types";

export type CloseAllMethod = "market" | "limit-mid";

const ACTIVE_CLOSE_ORDER_STATUSES = new Set<OrderStatus>([
  "NEW",
  "PENDING_ACTIVATION",
  "PARTIALLY_FILLED",
]);

const TP_ORDER_TYPES = new Set([
  "TAKE_PROFIT",
  "TAKE_PROFIT_MARKET",
  "TAKE_PROFIT_LIMIT",
]);

const SL_ORDER_TYPES = new Set(["STOP", "STOP_MARKET", "STOP_LOSS_LIMIT"]);

/**
 * The active TP/SL triggers (close-position or reduce-only) on the position's
 * exact venue market, on either side. The side is deliberately not matched:
 * after a reverse, the old position's triggers sit on the side that would
 * close the old direction, and they must go with the position all the same.
 */
export function getPositionTpSlOrders(position: Position, orders: Order[]) {
  return orders.filter(
    (order) =>
      order.symbol === position.symbol &&
      (!position.venue || order.venue === position.venue) &&
      ACTIVE_CLOSE_ORDER_STATUSES.has(order.status) &&
      (order.reduceOnly || order.closePosition) &&
      (TP_ORDER_TYPES.has(order.orderType) ||
        SL_ORDER_TYPES.has(order.orderType)),
  );
}

function getFullCloseLimitOrdersToReplace(
  orders: Order[],
  symbol: string,
  side: Order["side"],
  venue?: Position["venue"],
) {
  return orders.filter(
    (order) =>
      order.symbol === symbol &&
      (!venue || order.venue === venue) &&
      order.side === side &&
      order.orderType === "LIMIT" &&
      order.closePosition &&
      ACTIVE_CLOSE_ORDER_STATUSES.has(order.status),
  );
}

export function getCloseAllOrdersToCancel(
  positions: Position[],
  orders: Order[],
  method: CloseAllMethod,
) {
  const byId = new Map<string, Order>();

  for (const position of positions) {
    const closeSide = position.quantity > 0n ? "SELL" : "BUY";
    const associatedOrders = getPositionTpSlOrders(position, orders);
    if (method === "limit-mid") {
      associatedOrders.push(
        ...getFullCloseLimitOrdersToReplace(
          orders,
          position.symbol,
          closeSide,
          position.venue,
        ),
      );
    }
    for (const order of associatedOrders) {
      byId.set(order.orderId, order);
    }
  }

  return [...byId.values()];
}

export function countRejectedSettledResults(
  results: PromiseSettledResult<unknown>[],
) {
  return results.filter((result) => result.status === "rejected").length;
}

export interface CancelOrdersResult {
  failed: number;
  /** The first cancel failure, for the user-facing reason. */
  firstError?: unknown;
}

/** Cancels the orders in parallel, silently, and reports how many failed. */
export async function cancelOrdersSettled(
  orders: Order[],
  cancelOrder: (input: {
    orderId: string;
    silent: boolean;
    refetchOnSuccess: boolean;
  }) => Promise<unknown>,
): Promise<CancelOrdersResult> {
  const results = await Promise.allSettled(
    orders.map((order) =>
      cancelOrder({ orderId: order.orderId, silent: true, refetchOnSuccess: false }),
    ),
  );
  const rejected = results.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  return { failed: rejected.length, firstError: rejected[0]?.reason };
}
