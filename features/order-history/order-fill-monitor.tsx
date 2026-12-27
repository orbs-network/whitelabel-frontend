"use client";

import type { Order } from "@orbs-network/spot-ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useConnection } from "wagmi";
import { useHistoryOrdersQuery } from "@/lib/hooks/use-history-orders-query";
import { refreshBalancesAfterFill } from "@/lib/balance-client";
import { useSpotPartner } from "@/lib/hooks/use-spot-partner";
import { useSpotApiUrl } from "@/lib/hooks/use-spot-api-url";
import { DEFAULT_SPOT_API_URL } from "@/lib/spot/api";
import { getOrderFillEvents } from "@/lib/spot/fill-events";
import { useRecentOrder } from "@/lib/spot/recent-order";
import { notifyOrderFilled } from "@/lib/spot/fill-notifications";

/** Observe wallet-wide fills even when history is closed. */
export function OrderFillMonitor() {
  const { data: orders } = useHistoryOrdersQuery();
  const { partner } = useSpotPartner();
  const apiUrl = useSpotApiUrl();
  const queryClient = useQueryClient();
  const { address } = useConnection();
  const previous = useRef<{ key: string; orders: Order[]; startedAt: number } | undefined>(
    undefined,
  );
  const key = `${apiUrl}:${partner}:${address}`;
  useEffect(() => {
    if (!orders) return;
    // Include locally submitted snapshots even before the first history result;
    // they may have filled before indexing caught up.
    const submitted = useRecentOrder.getState().submitted.filter(order => order.maker.toLowerCase() === address?.toLowerCase()
      && (order.apiUrl ?? DEFAULT_SPOT_API_URL) === apiUrl);
    const baseline = previous.current?.key === key ? previous.current : undefined;
    const submittedKeys = new Set(submitted.map(order => `${order.chainId}:${order.historyKey}`));
    const candidates = baseline ? orders : orders.filter(order => submittedKeys.has(`${order.chainId}:${order.historyKey}`));
    if (baseline || submitted.length) {
      const changed = new Map<number, { tokens: string[]; events: string[]; hashes: string[] }>();
      for (const { order, completed, fillChanged, hashes } of getOrderFillEvents([...submitted, ...(baseline?.orders ?? [])], candidates, baseline?.startedAt ?? Date.now())) {
        if (completed) notifyOrderFilled(order, apiUrl);
        if (fillChanged) {
          const group = changed.get(order.chainId) ?? { tokens: [], events: [], hashes: [] };
          group.tokens.push(order.srcTokenAddress, order.dstTokenAddress);
          group.events.push(`${order.id}:${order.srcAmountFilled}:${order.dstAmountFilled}`);
          group.hashes.push(...hashes);
          changed.set(order.chainId, group);
        }
      }
      // One poll can update several orders; refresh the shared balance query once.
      if (address) for (const [network, group] of changed) {
        void refreshBalancesAfterFill(queryClient, network, address, group.tokens, [], group.events.sort().join(","), group.hashes);
      }
    }
    previous.current = { key, orders, startedAt: baseline?.startedAt ?? Date.now() };
  }, [orders, queryClient, address, key, apiUrl]);
  return null;
}
