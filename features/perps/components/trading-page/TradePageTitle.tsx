import { useEffect, useMemo } from "react";

import { usePrice } from "@/features/perps/hooks/useBinancePrices";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { getTradePageDocumentTitle } from "./tradeDocumentTitle";

export function TradePageTitle() {
  const { symbol, market } = useTradeSymbol();
  const priceData = usePrice(symbol);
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

  return null;
}

export default TradePageTitle;
