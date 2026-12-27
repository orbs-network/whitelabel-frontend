import type { TradeItem } from "../types";

export function accountPollInterval(
  account: { positions: readonly unknown[]; orders: readonly unknown[] } | undefined,
  paused: boolean,
) {
  if (paused) return false;
  return account?.positions.length || account?.orders.length ? 4_000 : 15_000;
}

// Trade IDs increase within an account. Loading older pages must not replay fills.
export function detectFills(previous: number | undefined, trades: TradeItem[]) {
  let latest = previous ?? 0;
  const fills = new Map<number, TradeItem>();
  for (const trade of trades) {
    if (!Number.isSafeInteger(trade.id)) continue;
    latest = Math.max(latest, trade.id);
    if (previous !== undefined && trade.id > previous) fills.set(trade.id, trade);
  }
  return { latest, fills: [...fills.values()].sort((a, b) => a.id - b.id) };
}

// REST trade rows omit the order ID. Match one local confirmation per fill.
export function fillKey(account: string, trade: Pick<TradeItem, "symbol" | "side" | "quantity" | "venue" | "venueSymbol">) {
  return [account.toLowerCase(), trade.venue, trade.venueSymbol, trade.symbol, trade.side.toUpperCase(), trade.quantity].join(":");
}
