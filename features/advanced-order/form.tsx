"use client";

import { useSelectedFormTab } from "@/lib/hooks/use-form-tab";
import { AdvancedOrderContent } from "./content";
import {
  OrderFormContext,
  useCalculatedOrder,
} from "./use-order-form";
import { getOrderType } from "./utils";

export function AdvancedOrderForm() {
  const { selectedTab } = useSelectedFormTab();

  const model = useCalculatedOrder(getOrderType(selectedTab.value));

  return (
    <OrderFormContext.Provider value={model}>
      <AdvancedOrderContent />
    </OrderFormContext.Provider>
  );
}
