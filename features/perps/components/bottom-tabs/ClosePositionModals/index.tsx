import { Button } from "@/components/ui/button";
import { useCallback, useMemo, useState } from "react";
import BN from "perps-bignumber";
import type { Position } from "@/features/perps/types";
import { LimitCloseModal } from "./LimitCloseModal";
import { MarketCloseModal } from "./MarketCloseModal";
import { ReversePositionModal } from "./ReversePositionModal";
import { useMarketClosePosition } from "@/features/perps/hooks/mutations/useMarketClosePosition";
import { marketIDFromPosition } from "@/features/perps/utils/venueMarkets";
import { useReversePosition } from "@/features/perps/hooks/mutations/useClosePosition";
import { useUserPreferencesStore } from "@/features/perps/stores/userPreferencesStore";
import { useMarket } from "@/features/perps/hooks/useMarkets";
import { resolveCloseParams } from "./utils";
import { cn } from "@/features/perps/lib/utils";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

export { TpSlModal } from "./TpSlModal";

type CloseMode = "limit" | "market" | "reverse";
type CloseActionVariant = "button" | "link";
type CloseActionLabels = "short" | "close";

export function ClosePositionModals({
  position,
  variant = "button",
  labels = "short",
}: {
  position: Position;
  variant?: CloseActionVariant;
  labels?: CloseActionLabels;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<CloseMode | null>(null);
  const { isLong, absQuantity } = useMemo(() => {
    const quantity = BN(position.quantity.toString());
    return {
      isLong: quantity.gt(0),
      absQuantity: quantity.abs(),
    };
  }, [position.quantity]);
  const skipCloseConfirm = useUserPreferencesStore(
    (s) => s.skipClosePositionConfirm,
  );
  const { closePosition, isPending } = useMarketClosePosition(position);
  const { mutateAsync: reversePosition, isPending: isReversing } =
    useReversePosition();
  const market = useMarket(position.symbol);
  const qtyPrecision = market?.quantityPrecision ?? 8;

  const handleMarketClose = useCallback(async () => {
    if (skipCloseConfirm) {
      const { quantity } = resolveCloseParams(absQuantity, 100, qtyPrecision);
      const input = {
        symbol: position.symbol,
        market: marketIDFromPosition(position),
        orderType: "MARKET" as const,
        side: isLong ? ("SELL" as const) : ("BUY" as const),
        quantity,
        closePosition: true,
      };
      await closePosition(input, t("Order submitted"));
    } else {
      setMode("market");
    }
  }, [
    absQuantity,
    closePosition,
    isLong,
    position,
    qtyPrecision,
    skipCloseConfirm,
    t,
  ]);
  const handleReverse = useCallback(async () => {
    if (skipCloseConfirm) {
      try {
        await reversePosition(position);
      } catch {
        // Toast/error ownership lives in useReversePosition.
      }
    } else {
      setMode("reverse");
    }
  }, [position, reversePosition, skipCloseConfirm]);
  const actionClassName = useMemo(
    () =>
      cn(
        "transition-colors font-semibold disabled:cursor-not-allowed disabled:opacity-50",
        variant === "link"
          ? "px-0 py-0 text-[12px] text-content-secondary hover:text-content"
          : "px-3 py-1 text-[12px] md:px-2.5 md:py-1 md:text-[11px] rounded bg-content-muted/10 hover:bg-content-muted/20 text-content-secondary",
      ),
    [variant],
  );
  const limitLabel = labels === "close" ? "Limit Close" : "Limit";
  const marketLabel = labels === "close" ? "Market Close" : "Market";

  return (
    <>
      <div
        className={cn(
          "flex items-center",
          variant === "link" ? "gap-3" : "gap-1.5",
        )}
      >
        <Button unstyled
          type="button"
          onClick={() => setMode("limit")}
          className={actionClassName}
        >
          {t(limitLabel)}</Button>
        <Button unstyled
          type="button"
          onClick={handleMarketClose}
          disabled={isPending || isReversing}
          className={actionClassName}
        >
          {t(isPending ? "Closing..." : marketLabel)}
        </Button>
        <Button unstyled
          type="button"
          onClick={handleReverse}
          disabled={isPending || isReversing}
          className={actionClassName}
        >
          {t(isReversing ? "Reversing..." : "Reverse")}
        </Button>
      </div>

      <LimitCloseModal
        position={position}
        isLong={isLong}
        absQuantity={absQuantity}
        onClose={() => setMode(null)}
        isOpen={mode === "limit"}
      />
      <MarketCloseModal
        position={position}
        isLong={isLong}
        absQuantity={absQuantity}
        onClose={() => setMode(null)}
        isOpen={mode === "market"}
      />
      <ReversePositionModal
        position={position}
        isLong={isLong}
        onClose={() => setMode(null)}
        isOpen={mode === "reverse"}
      />
    </>
  );
}
