import { useTranslation } from "../useSafeTranslation";
import { useCallback, useLayoutEffect, useRef } from "react";
import { useActiveAddress } from "../useActiveAddress";
import { useCurrentPartnerChainKey } from "../useCurrentPartnerChain";
import { useAuthSession } from "../useAuthSession";
import { resolveCurrentPartnerChainKey } from "../../config/constants";
import { createTradingWriteQueue } from "../../utils/paceTradingWrites";

export function useTradingWriteQueue() {
  const { t } = useTranslation();
  const address = useActiveAddress();
  const chain = useCurrentPartnerChainKey();
  const { sessionPublicKey } = useAuthSession();
  const scope = JSON.stringify([address, chain, sessionPublicKey]);
  const active = useRef<string | null>(scope);
  useLayoutEffect(() => {
    active.current = scope;
    return () => { active.current = null; };
  }, [scope]);

  return useCallback(() => {
    const enqueue = createTradingWriteQueue();
    function checkScope() {
      if (active.current !== scope || resolveCurrentPartnerChainKey() !== chain) {
        throw new Error(t("Trading session changed. Check your positions before continuing."));
      }
    }
    return <T,>(write: (check: () => void) => Promise<T>) => enqueue(() => {
      checkScope();
      return write(checkScope);
    });
  }, [chain, scope, t]);
}
