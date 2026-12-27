import { useMultiVenueCapabilities } from "../hooks/useMultiVenueCapabilities";
import { useVenueMarketData } from "../hooks/useVenueMarketData";
import { useFillNotifications } from "../hooks/useFillNotifications";
import { useBinanceSocket } from "../hooks/useBinancePrices";
import { useIsMobile } from "../hooks/useIsMobile";
import { useOrderBookSocket } from "@/features/perps/hooks/useOrderBook";
import { MobileTradingPage } from "@/features/perps/components/trading-page/MobileTradingPage";
import DesktopTradingPage from "@/features/perps/components/trading-page/DesktopTradingPage";
import { TradeRouteSymbolSync } from "@/features/perps/components/trading-page/TradeRouteSymbolSync";
import TradePageTitle from "@/features/perps/components/trading-page/TradePageTitle";
import { useMarkets } from "@/features/perps/hooks/useMarkets";

const Listeners = () => {
  // Initialize data fetching and WebSocket connections
  useMarkets();
  const capabilities = useMultiVenueCapabilities();
  useVenueMarketData(capabilities.enabled);
  useFillNotifications();
  useBinanceSocket();
  useOrderBookSocket();

  return null;
};

export function TradingPage() {
  const isMobile = useIsMobile();

  return (
    <>
      <TradePageTitle />
      <TradeRouteSymbolSync />
      {isMobile ? <MobileTradingPage /> : <DesktopTradingPage />}
      <Listeners />
    </>
  );
}
