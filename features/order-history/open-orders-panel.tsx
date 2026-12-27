"use client";

import { Button } from "@/components/ui/button";
import type { MouseEventHandler } from "react";
import { ArrowRightIcon, Clock3Icon } from "lucide-react";
import { useSelectedFormTab } from "@/lib/hooks/use-form-tab";
import { FormTab } from "@/lib/types";
import { useOpenOrders } from "./use-open-orders";
import styles from "./open-orders-panel.module.css";

export function OpenOrdersPanel({ onClick }: { onClick: MouseEventHandler<HTMLButtonElement> }) {
  const { count, isConnected, address, isLoading, isError, dataUpdatedAt } = useOpenOrders();
  const { selectedTab } = useSelectedFormTab();

  if (selectedTab.value === FormTab.SWAP || !isConnected || !address) return null;
  const label = isLoading ? "Loading orders…" : isError && !dataUpdatedAt ? "Orders unavailable" : `${count} open ${count === 1 ? "order" : "orders"}`;

  return (
    <Button unstyled
      data-open-orders-summary
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className={styles.summary}
    >
      <Clock3Icon aria-hidden="true" className={styles.icon} />
      <span role="status" aria-atomic="true">{label}</span>
      <ArrowRightIcon aria-hidden="true" className={styles.arrow} />
    </Button>
  );
}
