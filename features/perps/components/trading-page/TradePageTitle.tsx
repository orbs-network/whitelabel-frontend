import { useEffect, useMemo } from "react";

import { getPartnerDocumentTitle } from "@/features/perps/config/partners";
import { useSelectedMarketPrice } from "@/features/perps/hooks/useVenuePrices";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { getTradePageDocumentTitle } from "./tradeDocumentTitle";

export function TradePageTitle() {
  const { symbol, market } = useTradeSymbol();
  const priceData = useSelectedMarketPrice(symbol);
  const price = priceData?.markPrice ?? priceData?.price ?? null;
  const pricePrecision = market?.pricePrecision ?? 2;

  const title = useMemo(
    () =>
      getTradePageDocumentTitle({
        price,
        pricePrecision,
        symbol,
      }),
    [price, pricePrecision, symbol],
  );

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    return () => {
      document.title = getPartnerDocumentTitle();
    };
  }, []);

  return null;
}

export default TradePageTitle;
