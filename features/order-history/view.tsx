"use client";

import { useTranslations } from "@/lib/use-translations";
import { FetchOrdersDeveloperButton } from "@developer-tools";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { StyledSelect } from "@/components/ui/styled-select";
import { HistoryViewTabs } from "./history-view-tabs";
import { useWalletConnectModal } from "@/features/wallet-connection/provider";
import { OrderFilter } from "@orbs-network/spot-ui";
import { ORDER_FILTER_OPTIONS, getOrderFilterLabel, getNoOrdersTitle, type HistoryFilter } from "./format";
import { HistoryPresentation, HistoryTitle } from "./presentation";
import { OrderActivityList } from "./activity-list";
import { OrderDetailsModal } from "./details-modal";
import { useOrderHistory } from "./use-order-history";
import { NetworkFilter } from "./network-filter";
import { orderTypes, type OrderTypeFilter } from "./activity-model";
import { OrderSearch } from "./order-search";

const statusOptions = ORDER_FILTER_OPTIONS.map(value => ({
  value,
  label: value === OrderFilter.All ? "All statuses" : getOrderFilterLabel(value),
}));

export function OrderHistoryPage() {
  return (
    <div data-orders-workspace>
      <OrderHistoryView presentation="page" />
    </div>
  );
}

export function OrderHistoryModal({ initialFilter, open, onOpenChange, onCloseAutoFocus }: {
  initialFilter: OrderFilter;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const connectAfterClose = useRef(false);
  const { openConnectModal } = useWalletConnectModal();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-order-history
        aria-describedby={undefined}
        presentation="center"
        onOpenAutoFocus={event => {
          if (event.target instanceof HTMLElement) event.target.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={event => {
          onCloseAutoFocus(event);
          if (connectAfterClose.current) {
            connectAfterClose.current = false;
            openConnectModal?.();
          }
        }}
        className="!flex h-auto w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-[22px] border-border/80 p-0"
      >
        <OrderHistoryView presentation="modal" initialFilter={initialFilter} onConnect={() => {
          connectAfterClose.current = true;
          onOpenChange(false);
        }} />
      </DialogContent>
    </Dialog>
  );
}

function OrderHistoryEmpty({
  hasWallet,
  onConnect,
  selectedFilter,
}: {
  hasWallet: boolean;
  onConnect?: () => void;
  selectedFilter: HistoryFilter;
}) {
  const t = useTranslations();
  const { openConnectModal } = useWalletConnectModal();
  return (
    <EmptyState
      title={
        hasWallet
          ? t(getNoOrdersTitle(selectedFilter))
          : t("Your activity, in one place")
      }
      description={
        hasWallet
          ? selectedFilter === OrderFilter.All ? t("Your swaps and orders will appear here.") : t("Try another status or network.")
          : t("Connect your wallet to view your swaps and orders.")
      }
      action={!hasWallet && <Button onClick={onConnect ?? openConnectModal}>{t("Connect Wallet")}</Button>}
    />
  );
}

function OrderHistoryView({ presentation, initialFilter, onConnect }: { initialFilter?: OrderFilter; presentation: "modal" | "page"; onConnect?: () => void }) {
  const {
    address, orders, networks, drawer, selectedOrder,
    selectedFilter, setSelectedFilter, selectedNetwork, setSelectedNetwork,
    loading, error, refetch,
    filteredOrders, filterScope,
  } = useOrderHistory(presentation, initialFilter);
  const t = useTranslations();
  const [orderType, setOrderType] = useState<OrderTypeFilter>("all");
  const [search, setSearch] = useState("");

  const content = (
    <HistoryPresentation.Provider value={presentation}>
      <DialogHeader data-history-toolbar className="shrink-0 px-5 pb-6 pt-5 text-left">
        <div data-history-heading className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <HistoryTitle className="min-w-0 text-[16px] font-semibold leading-none [overflow-wrap:anywhere]">
              {t("Activity")}
            </HistoryTitle>
            <FetchOrdersDeveloperButton
              isLoading={loading}
              orders={orders}
            />
          </div>
          {presentation === "page" && <p data-history-scope className="mt-2 text-xs text-muted-foreground">Track swaps and manage orders across networks.</p>}
        </div>
        {presentation === "modal" ? (
          <>
            <OrderSearch value={search} onChange={setSearch} />
            <div data-activity-tools>
              <StyledSelect
                aria-label={t("status")}
                options={statusOptions.map(option => ({ ...option, label: t(option.label) }))}
                value={selectedFilter}
                onValueChange={setSelectedFilter}
              />
              <StyledSelect<OrderTypeFilter>
                aria-label={t("orderType")}
                options={[
                  { value: "all", label: t("All types") },
                  ...(Object.keys(orderTypes) as (keyof typeof orderTypes)[]).map(value => ({ value, label: t(value) })),
                ]}
                value={orderType}
                onValueChange={setOrderType}
              />
              <NetworkFilter value={selectedNetwork} onValueChange={setSelectedNetwork} />
            </div>
          </>
        ) : (
          <div data-history-filters className="flex min-w-0 items-center gap-2">
            <OrderSearch value={search} onChange={setSearch} />
            <div data-history-network-filter>
              <NetworkFilter value={selectedNetwork} onValueChange={setSelectedNetwork} />
            </div>
            <HistoryViewTabs value={selectedFilter} onChange={setSelectedFilter} />
          </div>
        )}
      </DialogHeader>

      <div data-history-body id="history-order-results"
        role={presentation === "page" ? "tabpanel" : "region"}
        aria-label={presentation === "modal" ? "Activity results" : undefined}
        aria-labelledby={presentation === "page" ? `history-view-${selectedFilter.toLowerCase()}` : undefined}
        className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5">
        {error && orders.length > 0 && (
          <div role="alert" className="flex flex-wrap items-center gap-2 border border-border p-3 text-xs text-muted-foreground">
            <p className="min-w-0 flex-1">Could not refresh activity. Showing the last available results.</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={networks.isFetching}>Retry</Button>
          </div>
        )}
        <OrderActivityList
          scope={filterScope}
          contained={presentation === "modal"}
          view={selectedFilter === OrderFilter.Open || selectedFilter === OrderFilter.All ? "open" : "history"}
          network={selectedNetwork}
          orderType={orderType}
          orders={filteredOrders}
          allOrders={orders}
          search={search}
          onClearSearch={() => setSearch("")}
          onSelect={drawer.select}
        >
          {error ? (
            <div role="alert" className="flex min-h-60 flex-col items-center justify-center gap-3 p-5 text-sm">
              <p>Could not load activity.</p>
              <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
            </div>
          ) : loading ? (
            <div role="status" className="flex min-h-60 items-center justify-center gap-3 text-sm text-muted-foreground"><Spinner className="size-5" />Loading activity…</div>
          ) : <OrderHistoryEmpty onConnect={onConnect} hasWallet={Boolean(address)} selectedFilter={selectedFilter} />}
        </OrderActivityList>
      </div>
    </HistoryPresentation.Provider>
  );

  return (
    <>
      {presentation === "page" ? (
        <section data-order-history data-history-page data-history-view="table">
          {content}
        </section>
      ) : content}
      <OrderDetailsModal
        orderId={drawer.orderId}
        order={selectedOrder}
        chainId={drawer.chainId}
        hasWallet={Boolean(address)}
        loading={loading}
        error={error}
        onClose={drawer.close}
        onCloseAutoFocus={drawer.restoreFocus}
        onRetry={() => void refetch()}
      />
    </>
  );
}
