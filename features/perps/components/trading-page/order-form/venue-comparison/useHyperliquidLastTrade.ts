import { useEffect, useState } from "react";
import { useCurrentPartnerChainKey } from "@/features/perps/hooks/useCurrentPartnerChain";
import { useVenueMarketData } from "@/features/perps/hooks/useVenueMarketData";
import { getHyperliquidStreamUrl, subscribeHyperliquid, type HyperliquidTrade } from "@/features/perps/lib/hyperliquid/stream";
import type { VenueComparisonMarket } from "./venueComparisonMarkets";

const REFRESH_MS = 30_000;
const MAX_OBSERVATION_AGE_MS = 90_000;
type Observation = { key: string; price: number; tradeTime: number; observedAt: number };

// A trade's time identifies its order; receipt time measures data availability.
export function latestHyperliquidTrade(trades: unknown, coin: string): { price: number; tradeTime: number } | undefined {
  if (!Array.isArray(trades)) return undefined;
  let latest: { price: number; tradeTime: number } | undefined;
  for (const trade of trades as HyperliquidTrade[]) {
    const price = Number(trade?.px);
    if (trade?.coin !== coin || !Number.isFinite(price) || price <= 0 ||
        !Number.isSafeInteger(trade.time) || trade.time <= 0) continue;
    if (!latest || trade.time > latest.tradeTime) latest = { price, tradeTime: trade.time };
  }
  return latest;
}

export function useHyperliquidLastTrade(market: VenueComparisonMarket | undefined, active: boolean) {
  const chain = useCurrentPartnerChainKey();
  const snapshots = useVenueMarketData(active).data;
  const source = snapshots?.find((entry) => entry.market.venue === "HYPERLIQUID" &&
    entry.market.symbol === market?.symbol && entry.market.venueSymbol === market?.venueSymbol);
  const network = source?.streamNetwork;
  const coin = market?.venueSymbol;
  const key = active && coin && (network === "mainnet" || network === "testnet")
    ? JSON.stringify([chain, network, coin]) : undefined;
  const [observation, setObservation] = useState<Observation>();
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    if (!key || !coin || (network !== "mainnet" && network !== "testnet")) return;
    const url = getHyperliquidStreamUrl(network);
    if (!url) return;
    let activeSubscription = true;
    const abort = new AbortController();
    const accept = (data: unknown) => {
      const trade = latestHyperliquidTrade(data, coin);
      if (!activeSubscription || !trade) return;
      const observedAt = Date.now();
      setClock(observedAt);
      setObservation((previous) => previous?.key === key && previous.tradeTime > trade.tradeTime
        ? previous : { key, ...trade, observedAt });
    };
    const refresh = () => {
      fetch(network === "mainnet" ? "https://api.hyperliquid.xyz/info" : "https://api.hyperliquid-testnet.xyz/info", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "recentTrades", coin }), signal: abort.signal,
      }).then((response) => response.ok ? response.json() : undefined).then(accept).catch(() => {});
    };
    const stop = subscribeHyperliquid(url, { type: "trades", coin }, accept);
    refresh();
    const timer = setInterval(() => { setClock(Date.now()); refresh(); }, REFRESH_MS);
    return () => { activeSubscription = false; abort.abort(); clearInterval(timer); stop(); };
  }, [key, coin, network]);

  return key && observation?.key === key && clock - observation.observedAt < MAX_OBSERVATION_AGE_MS
    ? observation.price : undefined;
}
