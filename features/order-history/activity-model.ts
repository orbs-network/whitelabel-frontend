import { OrderVariant, type Order } from "@orbs-network/spot-ui";
import { getOrderTypeLabel } from "./format";
import type { HistoryOrder } from "@/lib/spot/order-tokens";

export const pairKey = (order: Order) => `${order.srcTokenAddress.toLowerCase()}:${order.dstTokenAddress.toLowerCase()}`;
export const orderTypes = {
  swap: [OrderVariant.SWAP],
  limit: [OrderVariant.LIMIT],
  twap: [OrderVariant.TWAP_LIMIT, OrderVariant.TWAP_MARKET],
  stopLoss: [OrderVariant.STOP_LOSS_LIMIT, OrderVariant.STOP_LOSS_MARKET],
  takeProfit: [OrderVariant.TAKE_PROFIT_LIMIT, OrderVariant.TAKE_PROFIT_MARKET],
};
export type OrderTypeFilter = "all" | keyof typeof orderTypes;

export function matchesOrderSearch(order: HistoryOrder, search: string) {
  const query = search.trim().toLowerCase();
  const typeQuery = query.replace(/[-_\s]+/g, " ").trim();
  if (typeQuery && getOrderTypeLabel(order.type).toLowerCase().includes(typeQuery)) return true;
  return !query || [order.id, order.inputToken?.symbol, order.outputToken?.symbol, order.srcTokenAddress, order.dstTokenAddress]
    .some(value => value?.toLowerCase().includes(query));
}
