"use client";

import { useMemo } from "react";
import { useConnection } from "wagmi";
import type { Order } from "@orbs-network/spot-ui";
import { useSpotPartner } from "@/lib/hooks/use-spot-partner";
import { useSpotApiUrl } from "@/lib/hooks/use-spot-api-url";
import type { JsonContainer } from "./json-inspector";

export function useFetchOrdersInspectionData(orders: Order[]) {
  const { address } = useConnection();
  const { partner: exchange, platform } = useSpotPartner();
  const apiUrl = useSpotApiUrl();
  const request = useMemo(() => {
    const query: Record<string, string> = { swapper: address ?? "<connected-wallet-address>", exchange };
    if (platform) query.platform = platform;
    const endpoint = `${apiUrl}/orders`;
    return { data: { method: "GET", endpoint, apiUrl, partner: exchange, query } satisfies JsonContainer,
      url: `${endpoint}?${new URLSearchParams(query)}` };
  }, [address, exchange, apiUrl, platform]);
  const responseData = useMemo(() => JSON.parse(JSON.stringify({ orders: orders.filter(order => order.version === 2).map(order => order.rawOrder) })) as JsonContainer, [orders]);
  return { request, responseData, hasOrders: orders.some(order => order.version === 2) };
}
