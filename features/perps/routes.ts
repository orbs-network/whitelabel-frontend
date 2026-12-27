import { DEFAULT_TRADE_SYMBOL } from "@/features/perps/config/constants";
import { safeUpperCase } from "@/features/perps/lib/string";
import { getDisplaySymbol } from "@/features/perps/lib/utils";

export function tradePathForSymbol(symbol?: string) {
  const displaySymbol = getDisplaySymbol(symbol || DEFAULT_TRADE_SYMBOL);
  return `/trade/${safeUpperCase(displaySymbol)}`;
}
