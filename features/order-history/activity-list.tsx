"use client";

import { Button } from "@/components/ui/button";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslations } from "@/lib/use-translations";
import type { OrderTypeFilter } from "./activity-model";
import { useConnection } from "wagmi";
import { OrderStatus, type Order } from "@orbs-network/spot-ui";
import { useOrderActivity } from "./use-order-activity";
import type { ActivityRow } from "./use-activity-rows";
import { getActivityColumns } from "./activity-columns";
import { OrderActivityRow } from "./activity-row";
import { CancelOrderDialog } from "./cancel-order-dialog";
import { ActivityFeed, ActivityCardFeed } from "./activity-feed";
import { ActivityCard } from "./activity-card";
import { ActivityTable } from "./activity-table";
import styles from "./activity-list.module.css";
import { useSpotPartner } from "@/lib/hooks/use-spot-partner";

const activityKey = (row: ActivityRow) => row.original.historyKey;

export function OrderActivityList({ orders, allOrders, search = "", onClearSearch, view = "open", onSelect, children, contained = false, network = "all", orderType = "all", pair, scope = "" }: {
  orders: Order[]; view?: "open" | "history"; onSelect: (id: string, chainId: number) => void;
  allOrders?: Order[];
  orderType?: OrderTypeFilter;
  search?: string; onClearSearch?: () => void;
  children?: ReactNode; contained?: boolean; network?: string; pair?: string; scope?: string;
}) {
  const t = useTranslations();
  const { address } = useConnection();
  const { isDebugMode, partner } = useSpotPartner();
  const columns = getActivityColumns(isDebugMode);
  const [cancelKey, setCancelKey] = useState<string>();
  const onCancel = useCallback((order: Order) => setCancelKey(order.historyKey), []);
  const { filtered, pendingKeys, recentKey, recentAccount, query, symbolsLoading, symbolErrors, hasOrders } = useOrderActivity({
    orders, allOrders, search, view, network, pair, orderType, address,
  });
  const cancel = cancelKey && filtered.find(row => row.original.historyKey === cancelKey)?.original;
  const activePair = pair ?? "all";
  const total = filtered.length;
  const renderCard = useCallback((row: ActivityRow) => (
    <ActivityCard row={row} pending={pendingKeys.has(row.original.historyKey)} onSelect={onSelect} />
  ), [pendingKeys, onSelect]);
  const renderItem = useCallback((row: ActivityRow, index: number) => (
    <OrderActivityRow metadata={row} index={index} total={total} view={view} columns={columns} partner={partner}
      address={address} isPending={pendingKeys.has(row.original.historyKey)}
      isRecent={recentKey === row.original.historyKey && recentAccount === address?.toLowerCase()}
      onSelect={onSelect} onCancel={onCancel} />
  ), [total, view, columns, partner, address, pendingKeys, recentKey, recentAccount, onSelect, onCancel]);
  // Search updates the existing virtual list; remount only when its scope changes.
  const filterScope = `${scope}:${network}:${address}:${view}:${activePair}:${orderType}`;
  return <div className={styles.root} data-activity-list data-view={view} data-debug={isDebugMode} data-has-progress={orders.some(order => order.status === OrderStatus.Open)}>
    {query && symbolsLoading && <p role="status" className={styles.searchStatus}>Loading token symbols…</p>}
    {query && symbolErrors && <p role="status" className={styles.searchStatus}>Some token symbols couldn’t load. You can still search by token address.</p>}
    {contained ? filtered.length > 0 && (
      <ActivityCardFeed key={filterScope} items={filtered} label={t("Activity")} renderItem={renderCard} />
    ) : <ActivityTable>
      <div className={styles.header} data-activity-header aria-hidden="true">
        {columns.map(column => <div className={column.key === "placed" ? `${styles.field} ${styles.frozenCell}` : styles.field} key={column.key} data-column={column.key}>{column.label}</div>)}
        <div data-column="actions" />
      </div>
      {filtered.length > 0 && <ActivityFeed key={filterScope} items={filtered} itemKey={activityKey} label="Trading activity" renderItem={renderItem} />}
    </ActivityTable>}
    {!filtered.length && <div className={styles.empty}>{(query || orderType !== "all") && hasOrders ? <>
      <p role="status">{t(symbolsLoading ? "Searching activity…" : "No matching activity")}</p>
      {query && onClearSearch && <Button unstyled data-hover="text" type="button" onClick={onClearSearch}>{t("Clear search")}</Button>}
    </> : children ?? <p>No open orders for this pair.</p>}</div>}

    {cancel && cancel.status === OrderStatus.Open && <CancelOrderDialog key={cancel.historyKey} order={cancel} onClose={() => setCancelKey(undefined)} />}
  </div>;
}
