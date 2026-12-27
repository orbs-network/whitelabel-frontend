"use client";

import { useState, useRef, type MouseEvent, type ReactNode } from "react";
import { OrderFilter } from "@orbs-network/spot-ui";
import { OrderHistoryModal } from "@/features/order-history/view";
import { OrderHistoryTrigger } from "@/features/order-history/order-history-trigger";
import { OpenOrdersPanel } from "@/features/order-history/open-orders-panel";

/** Keep the open-orders shortcut directly below the trading form. */
export function TradingWorkspace({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [initialFilter, setInitialFilter] = useState(OrderFilter.All);
  const trigger = useRef<HTMLButtonElement | null>(null);
  function showActivity(event: MouseEvent<HTMLButtonElement>, filter = OrderFilter.All) {
    trigger.current = event.currentTarget;
    setInitialFilter(filter);
    setOpen(true);
  }

  return (
    <div data-form-root data-trading-workspace className="relative mx-auto mb-20 mt-4 flex w-full min-w-0 flex-col gap-3">
      <OrderHistoryTrigger onClick={showActivity} />
      <div data-workspace-trade>
        {children}
      </div>
      <OpenOrdersPanel onClick={event => showActivity(event, OrderFilter.Open)} />
      <OrderHistoryModal
        initialFilter={initialFilter}
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}
      />
    </div>
  );
}
