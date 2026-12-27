import { venueLabel } from "@/features/perps/hooks/useTradingMarkets";
import { getDisplaySymbol } from "@/features/perps/lib/utils";
import type { OrderHistoryItem } from "@/features/perps/types";

export function fundingCoinLabel(row: OrderHistoryItem): string {
  if (!row.symbol) return "--";
  const symbol = getDisplaySymbol(row.symbol);
  return row.venue ? `${symbol} · ${venueLabel(row.venue)}` : symbol;
}
