import { getCollateralSymbol } from "@/features/perps/utils/collateralDisplay";
import { useFormatSymbolAmount } from "@/features/perps/hooks/useFormatting";
import { useVenueSizeRules } from "@/features/perps/hooks/useVenueSizeRules";
import { useUserAccount } from "@/features/perps/hooks/useUserAccount";
import { compareSymbols, getDisplaySymbol } from "@/features/perps/lib/utils";
import {
  formatNumber,
  zeroWithDecimals,
} from "@/features/perps/utils/formatting";
import { useMemo } from "react";
import { DataRow } from "../../DataRow";
import { useTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";
import { useFormMarginInfo } from "@/features/perps/hooks/order-form/useFormMarginInfo";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";

const Balance = () => {
  const { rawAvailableBalance, isLoading } = useFormMarginInfo();

  return (
    <DataRow label="Available to Trade" isLoading={isLoading}>
      {formatNumber(rawAvailableBalance, { decimalScale: 2 })} {getCollateralSymbol()}
    </DataRow>
  );
};

const CurrentPosition = () => {
  const { symbol } = useTradeSymbol();
  const venue = useOrderFormStore((state) => state.venue);
  const { data: userAccount, isLoading } = useUserAccount();
  const formatAmount = useFormatSymbolAmount();
  const precision = useVenueSizeRules(symbol, venue).quantityPrecision;
  const currentPosition = useMemo(
    () =>
      userAccount?.positions.find(
        (p) => compareSymbols(p.symbol, symbol) && (!venue || p.venue === venue),
      ),
    [userAccount, symbol, venue],
  );
  const currentQuantity = currentPosition?.quantity;
  const displayQuantity =
    currentQuantity && currentQuantity < 0n ? -currentQuantity : currentQuantity;
  const positionColor =
    currentQuantity === undefined || currentQuantity === 0n
      ? undefined
      : currentQuantity > 0n
        ? "text-up"
        : "text-down";

  return (
    <DataRow label="Current Position" valueClassName={positionColor} isLoading={isLoading}>
      {currentPosition
        ? formatAmount(displayQuantity, symbol, "quantity", precision)
        : zeroWithDecimals(precision)}{" "}
      {getDisplaySymbol(symbol)}
    </DataRow>
  );
};

export const BalanceAndCurrentPosition = () => {
  return (
    <div className="mb-4 flex flex-col gap-[5px]">
      <Balance />
      <CurrentPosition />
    </div>
  );
};
