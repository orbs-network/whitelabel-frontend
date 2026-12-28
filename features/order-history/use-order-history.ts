"use client";

import { useCallback, useMemo, useState } from "react";
import { OrderFilter } from "@orbs-network/spot-ui";
import { useConnection } from "wagmi";
import { usePathname, useSearchParams } from "@/lib/navigation";
import { updateUrlSearchParams } from "@/lib/url-state";
import { useDataChainId } from "@/lib/hooks/use-data-chain-id";
import { filterAndSortOrders, getPageHistoryFilter, type HistoryFilter } from "./format";
import { useOrderSelection } from "./use-order-selection";
import { useNetworkOrders } from "./use-network-orders";

/** Own history reads and navigation state independently of its table/modal markup. */
export function useOrderHistory(presentation: "page" | "modal", initialFilter = OrderFilter.All) {
  const { address, isConnecting, isReconnecting } = useConnection();
  const chainId = useDataChainId();
  const networks = useNetworkOrders(true);
  const orders = networks.data;
  const [modalFilter, setModalFilter] = useState<HistoryFilter>(initialFilter);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const pageFilter = getPageHistoryFilter(searchParams.get("filter"));
  const selectedFilter = presentation === "page" ? pageFilter : modalFilter;
  const setSelectedFilter = useCallback((filter: HistoryFilter) => {
    if (presentation === "modal") {
      setModalFilter(filter);
      return;
    }
    updateUrlSearchParams(pathname, searchParams, params => {
      if (filter === OrderFilter.Open) params.delete("filter");
      else params.set("filter", filter.toLowerCase());
    });
  }, [pathname, searchParams, presentation]);
  const [selectedNetwork, setSelectedNetwork] = useState("all");
  const drawer = useOrderSelection(presentation === "page", chainId);
  const loading = isConnecting || isReconnecting || networks.isLoading;
  const { error, refetch } = networks;

  const filteredOrders = useMemo(
    () => filterAndSortOrders(orders, selectedFilter).filter(order => selectedNetwork === "all" || String(order.chainId) === selectedNetwork),
    [orders, selectedFilter, selectedNetwork],
  );
  const filterScope = `${selectedNetwork}:${address?.toLowerCase() ?? ""}:${selectedFilter}`;
  // Store only the stable ID. Resolving against the latest unfiltered order
  // list keeps details in sync after cancellation or any background refetch.
  const selectedOrder = useMemo(() => orders.find(order =>
    order.historyKey === drawer.orderId && order.chainId === drawer.chainId
  ), [orders, drawer.orderId, drawer.chainId]);

  return {
    address, orders, networks, drawer, selectedOrder,
    selectedFilter, setSelectedFilter, selectedNetwork, setSelectedNetwork,
    loading, error, refetch,
    filteredOrders, filterScope,
  };
}
