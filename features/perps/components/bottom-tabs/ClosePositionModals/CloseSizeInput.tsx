import { useState } from "react";
import BN from "perps-bignumber";
import { SizeInput, type SizeUnit } from "@/features/perps/components/size-input";
import { fromScaledQuantity } from "@/features/perps/utils/formatting";
import { deriveCloseSizeValue, typedCloseQuantity } from "./utils";
import { useMarket } from "@/features/perps/hooks/useMarkets";

export function CloseSizeInput({
  absQuantity,
  markPrice,
  baseAsset,
  onValueChange,
  hideInput
}: {
  absQuantity: BN;
  markPrice: number;
  baseAsset: string;
  /**
   * `typedQuantity` is set only when the user typed the size: it is the exact
   * 1e8-scaled quantity to order. It is undefined when the size came from the
   * percent control, and the percent then decides the size.
   */
  onValueChange: (rawValue: string, percent: number, typedQuantity?: bigint) => void;
  hideInput?: boolean;
}) {
  const precision = useMarket(baseAsset)?.quantityPrecision;
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>("asset");
  const [percent, setPercent] = useState(100);
  const [sizeValue, setSizeValue] = useState(() =>
    deriveCloseSizeValue(100, absQuantity, markPrice, "asset", precision)
  );


  const maxQtyNum = BN(fromScaledQuantity(BigInt(absQuantity.toFixed(0))));

  const handleInputChange = (rawValue: string) => {
    setSizeValue(rawValue);
    const inputValue = parseFloat(rawValue) || 0;
    if (maxQtyNum.lte(0) || inputValue <= 0) {
      setPercent(0);
      onValueChange(rawValue, 0);
      return;
    }
    const inputQty = sizeUnit === "usd" && markPrice > 0
      ? BN(inputValue).div(markPrice)
      : BN(inputValue);
    const pct = inputQty.div(maxQtyNum).multipliedBy(100).toNumber();
    setPercent(pct);
    onValueChange(
      rawValue,
      pct,
      typedCloseQuantity(rawValue, sizeUnit, markPrice, precision),
    );
  };

  const handlePercentChange = (pct: number) => {
    setPercent(pct);
    const value = deriveCloseSizeValue(pct, absQuantity, markPrice, sizeUnit, precision);
    setSizeValue(value);
    onValueChange(value, pct);
  };

  const handleUnitChange = (unit: SizeUnit) => {
    setSizeUnit(unit);
    const value = deriveCloseSizeValue(percent, absQuantity, markPrice, unit, precision);
    setSizeValue(value);
    onValueChange(value, percent);
  };

  return (
    <SizeInput
      value={sizeValue}
      percent={percent}
      onPercentChange={handlePercentChange}
      onInputChange={handleInputChange}
      baseAsset={baseAsset}
      sizeUnit={sizeUnit}
      onSizeUnitChange={handleUnitChange}
      decimalScale={precision}
      hideInput={hideInput}
      counterpartPrice={markPrice}
    />
  );
}
