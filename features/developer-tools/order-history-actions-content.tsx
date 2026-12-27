"use client";

import { Code2Icon } from "lucide-react";
import type { Order } from "@orbs-network/spot-ui";
import { Button } from "@/components/ui/button";
import { FETCH_ORDERS_CODE_SNIPPET } from "./snippets/code-examples";
import { JsonInspectorModal } from "./json-inspector";
import { OrdersSinkGuideLink } from "./orders-sink-guide-link";
import { useFetchOrdersInspectionData } from "./order-inspection-data";

export function FetchOrdersDeveloperButtonContent({
  isLoading,
  orders,
}: {
  isLoading?: boolean;
  orders: Order[];
}) {
  const { request, responseData, hasOrders } = useFetchOrdersInspectionData(orders);

  return (
    <JsonInspectorModal
      data={request.data}
      codeSnippet={FETCH_ORDERS_CODE_SNIPPET}
      curl={{
        method: "GET",
        url: request.url,
        headers: { Accept: "application/json" },
      }}
      description=""
      explanation="The Request tab shows the HTTP GET request used by order history across all networks for the connected wallet, exchange, and selected Spot API. The Response tab shows the raw RePermit records for the displayed orders. The SDK snippet returns normalized orders without loading configuration."
      requestResponseTabs
      requiresDeveloperMode={false}
      responseData={responseData}
      responseInitiallyCollapsed
      responseLabel="Orders JSON response"
      responseNotice={
        !isLoading && !hasOrders
          ? "Create an order to inspect developer data"
          : undefined
      }
      tabsInSectionHeader
      title="Fetch orders request"
      viewModeAction={<OrdersSinkGuideLink section="fetch-orders" />}
      triggerTooltip="View fetch orders request"
      trigger={
        <Button
          data-developer-trigger
          type="button"
          variant="outline"
          size="icon-sm"
          isLoading={isLoading}
          className="rounded-[10px] border-primary/35 text-primary "
          aria-label="Show how to fetch orders"
        >
          <Code2Icon aria-hidden="true" className="size-4" />
        </Button>
      }
    />
  );
}
