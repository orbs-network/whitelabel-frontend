import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeAccount } from "../lib/accountSocket";
import { useOrderOperationsStore } from "../stores/orderOperationsStore";
import { signWebSocketAuth } from "../utils/signing";
import { useAuthSession } from "./useAuthSession";
import { useCurrentPartnerChainIdentity } from "./useCurrentPartnerChain";
import { usePageVisible } from "./usePageVisible";
import { useSupportedChainId } from "./useSupportedChainId";

export function useAccountSocket(user?: `0x${string}`) {
  const visible = usePageVisible();
  const { sessionKey, sessionExpiresAt } = useAuthSession(user);
  const { partnerChainKey, partnerId } = useCurrentPartnerChainIdentity();
  const chainId = useSupportedChainId();
  const client = useQueryClient();

  useEffect(() => {
    if (!visible || !user || !chainId || !sessionKey || !sessionExpiresAt || sessionExpiresAt <= Date.now()) return;

    // One execution can produce several messages. Reconcile once and let the
    // existing trade-history cursor deduplicate notifications and local fills.
    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    function flush() {
      timer = undefined;
      if (!pending.size || useOrderOperationsStore.getState().pendingOrderReplacementCount) return;
      const keys = new Set(pending);
      pending.clear();
      void client.invalidateQueries({
        predicate: ({ queryKey: [key, second, third] }) => {
          if (typeof key !== "string" || !keys.has(key)) return false;
          if (key === "userData") return second === user && third === partnerChainKey;
          if (key === "userPortfolio") return second === partnerChainKey && third === user;
          return third === user;
        },
      });
    }
    const unsubscribe = useOrderOperationsStore.subscribe(state => {
      if (!state.pendingOrderReplacementCount && !timer) flush();
    });
    const disconnect = subscribeAccount({
      user, chainId, partnerId, partnerChainKey,
      sign: timestamp => signWebSocketAuth({ sessionKey, chainId, user, timestamp: BigInt(timestamp) }),
      onEvent(type) {
        pending.add("userData");
        pending.add("userPortfolio");
        if (type !== "POSITION_UPDATE") pending.add("order-history");
        if (type === "FILL" || type === "SUBSCRIBED") pending.add("trade-history");
        timer ??= setTimeout(flush, 100);
      },
    });
    const expiry = setTimeout(disconnect, sessionExpiresAt - Date.now());
    return () => {
      unsubscribe();
      disconnect();
      clearTimeout(expiry);
      clearTimeout(timer);
    };
  }, [visible, user, chainId, partnerId, partnerChainKey, sessionKey, sessionExpiresAt, client]);
}
