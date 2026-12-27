import { useEffect } from "react";
import { useLocation, useNavigate } from "@/features/perps/hooks/useRoute";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { useMultiVenueCapabilities } from "@/features/perps/hooks/useMultiVenueCapabilities";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";

// Market identity belongs to navigation, not to a separate order-form toggle.
export function TradeMarketVenueSync() {
  const { symbol } = useTradeSymbol();
  const { enabled, markets, isLoading, isError } = useMultiVenueCapabilities(symbol);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (isLoading) return;
    const store = useOrderFormStore.getState();
    const params = new URLSearchParams(search);
    const requested = params.get("venue");
    const selected = enabled && !isError
      ? (requested
          ? markets.find((entry) => entry.market.venue === requested)
          : markets.find((entry) => entry.openEnabled) ?? markets[0])
      : undefined;
    store.setVenue(selected?.market.venue ?? null);
    if (selected && !requested) {
      params.set("venue", selected.market.venue);
      navigate(pathname + "?" + params.toString(), { replace: true });
    }
  }, [enabled, isLoading, isError, markets, pathname, search, symbol, navigate]);
  return null;
}
