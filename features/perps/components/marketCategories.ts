import type { TradingMarket } from "@/features/perps/hooks/useTradingMarkets";

export const MARKET_CATEGORIES = ["All", "New Listing", "Crypto", "TradFi", "Pre-IPO", "Pre-Market", "USDC"] as const;
export type MarketCategory = typeof MARKET_CATEGORIES[number];

export interface BinanceCategoryMarket {
  symbol: string;
  status: string;
  contractType: string;
  quoteAsset: string;
  marginAsset: string;
  onboardDate: number;
  underlyingSubType: string[];
}

export type HyperliquidCategoryMap = Map<string, MarketCategory[]>;

function hyperliquidTags(category: string): MarketCategory[] {
  switch (category.trim().toLowerCase()) {
    case "crypto": return ["Crypto"];
    case "preipo": return ["TradFi", "Pre-IPO"];
    case "stock": case "stocks": case "equity": case "equities":
    case "indices": case "commodities": case "fx": case "rates": return ["TradFi"];
    default: return [];
  }
}

export async function fetchHyperliquidCategories(network: "mainnet" | "testnet", signal: AbortSignal): Promise<HyperliquidCategoryMap> {
  const response = await fetch(network === "mainnet" ? "https://api.hyperliquid.xyz/info" : "https://api.hyperliquid-testnet.xyz/info", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "perpCategories" }), signal,
  });
  if (!response.ok) throw new Error("Market categories are unavailable");
  const values: unknown = await response.json();
  if (!Array.isArray(values)) throw new Error("Market categories are unavailable");
  const markets: HyperliquidCategoryMap = new Map();
  const seen = new Set<string>();
  for (const value of values) {
    if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== "string" || !value[0] ||
        value[0].trim() !== value[0] || typeof value[1] !== "string") continue;
    const [coin, category] = value;
    if (seen.has(coin)) { markets.delete(coin); continue; }
    seen.add(coin);
    const tags = hyperliquidTags(category);
    if (tags.length) markets.set(coin, tags);
  }
  return markets;
}

const NEW_LISTING_WINDOW = 30 * 24 * 60 * 60 * 1000;

// Only classify an exact venue instrument that the exchange currently lists.
export function matchesMarketCategory(
  market: TradingMarket,
  category: MarketCategory,
  binance: Map<string, BinanceCategoryMarket> | undefined,
  now: number,
  hyperliquid?: HyperliquidCategoryMap,
): boolean {
  if (category === "All") return true;
  if (market.venue === "HYPERLIQUID") return category === "USDC" ||
    (!!market.venueSymbol && !!hyperliquid?.get(market.venueSymbol)?.includes(category));
  const native = binance?.get(market.venueSymbol ?? market.symbol);
  if (!native || native.status !== "TRADING") return false;
  if (category === "New Listing") {
    return native.onboardDate > 0 && native.onboardDate <= now &&
      now - native.onboardDate < NEW_LISTING_WINDOW;
  }
  if (category === "USDC") return native.quoteAsset === "USDC" && native.marginAsset === "USDC";
  if (category === "TradFi") return native.contractType === "TRADIFI_PERPETUAL";
  return native.underlyingSubType.includes(category);
}

export async function fetchBinanceCategories(baseUrl: string, signal: AbortSignal): Promise<Map<string, BinanceCategoryMarket>> {
  const response = await fetch(`${baseUrl}/fapi/v1/exchangeInfo`, { signal });
  if (!response.ok) throw new Error("Market categories are unavailable");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("symbols" in data) || !Array.isArray(data.symbols)) {
    throw new Error("Market categories are unavailable");
  }
  const markets = new Map<string, BinanceCategoryMarket>();
  for (const value of data.symbols) {
    if (!value || typeof value !== "object") continue;
    const item = value as Partial<BinanceCategoryMarket>;
    if (typeof item.symbol !== "string" || typeof item.status !== "string" ||
        typeof item.contractType !== "string" || typeof item.quoteAsset !== "string" ||
        typeof item.marginAsset !== "string" || !Array.isArray(item.underlyingSubType) ||
        !item.underlyingSubType.every((tag) => typeof tag === "string")) continue;
    markets.set(item.symbol, {
      symbol: item.symbol, status: item.status, contractType: item.contractType,
      quoteAsset: item.quoteAsset, marginAsset: item.marginAsset,
      onboardDate: typeof item.onboardDate === "number" ? item.onboardDate : 0,
      underlyingSubType: item.underlyingSubType,
    });
  }
  if (!markets.size) throw new Error("Market categories are unavailable");
  return markets;
}
