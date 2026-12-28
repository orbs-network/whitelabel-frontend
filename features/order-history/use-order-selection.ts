"use client";

import { useCallback, useRef, useState } from "react";
import { useSearchParams } from "@/lib/navigation";
import { pushUrlState } from "@/lib/url-state";

/** Keep Activity selections local to Swap. The orders page supports deep links. */
export function useOrderSelection(syncUrl: boolean, currentChainId: number) {
  const params = useSearchParams();
  const [selection, setSelection] = useState<{ orderId: string; chainId: number }>();
  const orderId = syncUrl ? params.get("order") || undefined : selection?.orderId;
  const chainId = syncUrl
    ? Number(params.get("orderChainId") ?? currentChainId)
    : selection?.chainId ?? currentChainId;
  const openedHref = useRef<string | undefined>(undefined);
  const trigger = useRef<HTMLElement | null>(null);

  const select = useCallback((id: string, orderChainId = currentChainId) => {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!syncUrl) {
      setSelection({ orderId: id, chainId: orderChainId });
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("account");
    url.searchParams.set("order", id);
    url.searchParams.set("orderChainId", String(orderChainId));
    openedHref.current = url.href;
    pushUrlState(url.href);
  }, [currentChainId, syncUrl]);

  const close = useCallback(() => {
    if (!syncUrl) {
      setSelection(undefined);
      return;
    }
    // Return to the table entry when opened here. A direct link must stay on
    // this site when closed, even if its previous history entry is elsewhere.
    if (openedHref.current === window.location.href) {
      openedHref.current = undefined;
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("account");
    url.searchParams.delete("order");
    url.searchParams.delete("orderChainId");
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  }, [syncUrl]);

  const restoreFocus = useCallback((event: Event) => {
    event.preventDefault();
    const target = trigger.current?.isConnected
      ? trigger.current
      : document.querySelector<HTMLElement>("[data-activity-tools] [role=combobox], [data-history-page] h1, #floating-open-orders-title");
    target?.focus({ preventScroll: true });
  }, []);

  return { orderId, chainId, select, close, restoreFocus };
}
