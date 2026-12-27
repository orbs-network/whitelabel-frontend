import { getHyperliquidStreamUrl } from "./stream";

// Hyperliquid's own size step per coin (szDecimals), read from its public
// `meta` endpoint: the same call the hedger makes before it places an HL order.
// Display and order-form sizing only; the hedger and TEE stay the authority.

// The venue's minimum order value in USD. The hedger applies the same $10.
export const HYPERLIQUID_MIN_NOTIONAL = "10";

// The info endpoint on the same network as the stream the UI already uses.
export function getHyperliquidInfoUrl(network?: string): string | undefined {
  const ws = getHyperliquidStreamUrl(network);
  if (!ws) return undefined;
  return ws.replace(/^wss:\/\//, "https://").replace(/\/ws$/, "/info");
}

export function parseHyperliquidSizeDecimals(meta: unknown): Record<string, number> {
  const universe = (meta as { universe?: unknown } | null)?.universe;
  const out: Record<string, number> = {};
  if (!Array.isArray(universe)) return out;
  for (const item of universe) {
    const { name, szDecimals } = (item ?? {}) as { name?: unknown; szDecimals?: unknown };
    if (typeof name !== "string" || !name) continue;
    if (!Number.isInteger(szDecimals) || (szDecimals as number) < 0 || (szDecimals as number) > 8) continue;
    out[name] = szDecimals as number;
  }
  return out;
}

export async function fetchHyperliquidSizeDecimals(url: string, signal?: AbortSignal): Promise<Record<string, number>> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "meta" }),
    signal,
  });
  if (!response.ok) throw new Error(`Hyperliquid meta: HTTP ${response.status}`);
  return parseHyperliquidSizeDecimals(await response.json());
}

// "0.00001" for 5 decimals, "1" for 0.
export function sizeStepFromDecimals(decimals: number): string {
  return decimals <= 0 ? "1" : `0.${"0".repeat(decimals - 1)}1`;
}
