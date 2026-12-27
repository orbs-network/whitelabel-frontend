import type { PriceData } from "@/features/perps/types";

// Check at consumption time too: a hanging refetch must not extend a quote's life.
export function isPriceStale(price: PriceData | undefined, now = Date.now()) {
  return !!price?.isStale || (price?.expiresAt !== undefined &&
    (!Number.isFinite(price.expiresAt) || now >= price.expiresAt));
}
