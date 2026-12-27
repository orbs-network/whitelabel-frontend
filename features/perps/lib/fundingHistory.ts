import type { OrderHistoryItem } from "@/features/perps/types";

// A settlement sequence can contain charges for several markets. Keep each
// signed charge distinct while recognizing the same row on overlapping pages.
export function fundingRowKey(row: OrderHistoryItem): string {
  return JSON.stringify([
    row.id,
    row.timestamp,
    row.venue ?? "LEGACY",
    row.symbol,
    row.venueSymbol ?? "",
    row.side,
    row.amount,
  ]);
}
