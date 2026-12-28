import { useAccountSocket } from "./useAccountSocket";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { detectFills, fillKey } from "../lib/accountPolling";
import { getDisplaySymbol, getMarketFromMarketsList } from "../lib/utils";
import { consumeLocalFill, useOrderOperationsStore } from "../stores/orderOperationsStore";
import { useActiveAddress } from "./useActiveAddress";
import { useAuthSession } from "./useAuthSession";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import { buildFillMessage } from "./useFormatFillMessage";
import { useMarkets } from "./useMarkets";
import { useIsPortfolioReadOnly, usePortfolioAddress } from "./usePortfolioAddress";
import { useTranslation } from "./useSafeTranslation";
import { useTradeHistory } from "./useTradeHistory";

export function useFillNotifications() {
  const address = useActiveAddress();
  const portfolio = usePortfolioAddress();
  const readOnly = useIsPortfolioReadOnly();
  const { isAuthenticated } = useAuthSession();
  const chain = useCurrentPartnerChainKey();
  const { t } = useTranslation();
  const { data: markets } = useMarkets();
  const pending = useOrderOperationsStore((state) => state.pendingOrderReplacementCount > 0);
  const enabled = isAuthenticated && !readOnly && address && address === portfolio;
  useAccountSocket(enabled ? address : undefined);
  const account = enabled ? `${chain}:${address}` : null;
  const { data, hasSnapshot } = useTradeHistory(enabled ? address : null);
  const cursor = useRef<{ account: string; latest: number } | null>(null);

  useEffect(() => {
    if (!account || !hasSnapshot) {
      cursor.current = null;
      return;
    }
    if (pending) return;
    const previous = cursor.current?.account === account ? cursor.current.latest : undefined;
    const { latest, fills } = detectFills(previous, data);
    cursor.current = { account, latest };
    for (const trade of fills) {
      const side = trade.side?.toUpperCase();
      if ((side !== "BUY" && side !== "SELL") || !/^\d+$/.test(trade.quantity)) continue;
      if (consumeLocalFill(fillKey(account, trade))) continue;
      const market = getMarketFromMarketsList(markets, getDisplaySymbol(trade.symbol));
      toast.success(buildFillMessage(
        { entryPrice: trade.price },
        { side, symbol: trade.symbol, quantity: BigInt(trade.quantity) },
        market?.pricePrecision ?? 2,
        market?.quantityPrecision ?? 8,
        t,
      ), { id: `fill-${account}-${trade.id}`, duration: 4000 });
    }
  }, [account, data, hasSnapshot, markets, pending, t]);
}
