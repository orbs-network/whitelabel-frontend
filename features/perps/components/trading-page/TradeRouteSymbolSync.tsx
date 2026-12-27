import { useEffect, useMemo, useLayoutEffect } from "react";
import { useLocation, useNavigate } from "@/features/perps/hooks/useRoute";
import { useMarkets } from "@/features/perps/hooks/useMarkets";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { compareSymbols } from "@/features/perps/lib/utils";
import { usePath } from "@/features/perps/hooks/useNavigation";
import { appRoutes } from "@/features/perps/routes";

export function TradeRouteSymbolSync() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { data: markets } = useMarkets();
  const { symbol: routeSymbol } = useTradeSymbol();
  const canonicalPath = appRoutes.trade(routeSymbol);
  const path = usePath(canonicalPath);

  const redirectPath = usePath(appRoutes.trade());
  const isKnownMarket = useMemo(() => {
    if (!markets?.length) return true;
    return markets.some((market) => compareSymbols(market.symbol, routeSymbol));
  }, [markets, routeSymbol]);

  useEffect(() => {
    if (pathname !== canonicalPath) {
      navigate(path, { replace: true });
    }
  }, [canonicalPath, navigate, path, pathname]);

  useEffect(() => {
    if (markets?.length && !isKnownMarket) {
      navigate(redirectPath, {
        replace: true,
      });
    }
  }, [isKnownMarket, markets, navigate, redirectPath]);

  useLayoutEffect(() => {
    if (!isKnownMarket) return;

    // Next remounts the symbol page, while the order form store survives.
    const previousSymbol = useOrderFormStore.getState().sizeSymbol;
    if (previousSymbol && previousSymbol !== routeSymbol) {
      useOrderFormStore.getState().resetSize();
    }
    if (routeSymbol !== previousSymbol) useOrderFormStore.setState({ sizeSymbol: routeSymbol });
  }, [isKnownMarket, routeSymbol]);

  return null;
}
