import { SL_ORDER_TYPES, TP_ORDER_TYPES } from "@/features/perps/config/constants";
import type { Order, Position } from "@/features/perps/types";
import { formatNumber } from "@/features/perps/utils/formatting";

const LIVE_POSITION_EXIT_STATUSES = new Set([
  "NEW",
  "PARTIALLY_FILLED",
]);

function isRelatedPositionOrder(order: Order, position: Position) {
  return position.quantity !== 0n &&
    order.symbol === position.symbol &&
    order.venue === position.venue &&
    (!position.venue || (!!position.venueSymbol && order.venueSymbol === position.venueSymbol)) &&
    order.side === (position.quantity > 0n ? "SELL" : "BUY") &&
    (LIVE_POSITION_EXIT_STATUSES.has(order.status) ||
      (order.status === "PENDING_ACTIVATION" && !isAttachedExitOrder(order))) &&
    (order.closePosition || (order.reduceOnly && order.quantity > 0n));
}

export function hasRelatedPositionOrders(orders: Order[] | undefined, position: Position) {
  return (orders ?? []).some((order) => isRelatedPositionOrder(order, position));
}

export type PositionExitDisplayLeg = { count: number; price?: bigint; partial: boolean };

// Display-only: attached and fixed-size exits must never be passed to the
// full-position editor, which has different replacement authority.
export function selectPositionDisplayExitOrders(orders: Order[] | undefined, position: Position) {
  const exits = (orders ?? []).filter((order) => isRelatedPositionOrder(order, position));
  const positionSize = position.quantity < 0n ? -position.quantity : position.quantity;
  const leg = (predicate: (order: Order) => boolean): PositionExitDisplayLeg => {
    const matching = exits.filter(predicate);
    const order = matching.length === 1 ? matching[0] : undefined;
    return {
      count: matching.length,
      price: order && order.stopPrice > 0n ? order.stopPrice : undefined,
      partial: !!order && !order.closePosition && order.quantity < positionSize,
    };
  };
  return { takeProfit: leg(isTakeProfitOrder), stopLoss: leg(isStopLossOrder) };
}

export function formatPositionDisplayExit(leg: PositionExitDisplayLeg, multiple: string, partial: string) {
  if (leg.count > 1) return multiple;
  if (!leg.price) return "--";
  return `${formatNumber(leg.price, { scaled: "domainPrice" })}${leg.partial ? ` (${partial})` : ""}`;
}

export function isLivePositionExitOrder(
  order: Order,
  symbol: string,
  venue?: Order["venue"],
) {
  return (
    order.symbol === symbol &&
    (!venue || order.venue === venue) &&
    LIVE_POSITION_EXIT_STATUSES.has(order.status) &&
    (order.reduceOnly || order.closePosition) &&
    (TP_ORDER_TYPES.has(order.orderType) || SL_ORDER_TYPES.has(order.orderType))
  );
}

export function isTakeProfitOrder(order: Order) {
  return TP_ORDER_TYPES.has(order.orderType);
}

export function isStopLossOrder(order: Order) {
  return SL_ORDER_TYPES.has(order.orderType);
}

export function isAttachedExitOrder(order: Order) {
  return !!order.parentOrderId || !!order.bracketGroupId || !!order.attachedRole;
}

export function isLiveFullPositionExitOrder(
  order: Order,
  symbol: string,
  venue?: Order["venue"],
) {
  return (
    isLivePositionExitOrder(order, symbol, venue) &&
    order.closePosition &&
    !isAttachedExitOrder(order)
  );
}

function selectPositionFormExitOrder(
  orders: Order[] | undefined,
  predicate: (order: Order) => boolean,
) {
  if (!orders) return undefined;
  return orders.find(predicate);
}

export function selectPositionExitOrders(
  orders: Order[] | undefined,
  symbol: string,
  venue?: Order["venue"],
) {
  const exitOrders = orders
    ?.filter((order) => isLiveFullPositionExitOrder(order, symbol, venue))
    .sort((a, b) => b.timestamp - a.timestamp);

  return {
    takeProfitOrder: selectPositionFormExitOrder(exitOrders, isTakeProfitOrder),
    stopLossOrder: selectPositionFormExitOrder(exitOrders, isStopLossOrder),
  };
}
