import type { CreateOrderInput } from "@/features/perps/hooks/mutations/useSubmitOrder";
import type { Position } from "@/features/perps/types";
import { toDomainTickPrice } from "@/features/perps/utils/formatting";

export function buildLimitCloseOrderInput({
  position,
  isLong,
  quantity,
  price,
  pricePrecision,
  isFullClose,
}: {
  position: Position;
  isLong: boolean;
  quantity: bigint;
  price: string;
  pricePrecision: number;
  isFullClose: boolean;
}): CreateOrderInput {
  return {
    symbol: position.symbol,
    orderType: "LIMIT",
    side: isLong ? "SELL" : "BUY",
    quantity,
    price: toDomainTickPrice(price, pricePrecision),
    closePosition: isFullClose,
    reduceOnly: !isFullClose,
  };
}
