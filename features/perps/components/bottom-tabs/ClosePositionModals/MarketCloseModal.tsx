import { useMemo, useState } from "react";
import BN from "perps-bignumber";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AuthGuardButton } from "@/features/perps/components/AuthGuardButton";
import { Button } from "@/components/ui/button";
import { SkipConfirmCheckbox } from "@/features/perps/components/skip-confirm-checkbox";
import { useMarketClosePosition } from "@/features/perps/hooks/mutations/useMarketClosePosition";
import { marketIDFromPosition } from "@/features/perps/utils/venueMarkets";
import { useUserPreferencesStore } from "@/features/perps/stores/userPreferencesStore";
import { useVenuePrice } from "@/features/perps/hooks/useVenuePrices";
import { useMarket } from "@/features/perps/hooks/useMarkets";
import type { Position } from "@/features/perps/types";
import { CloseSizeInput } from "./CloseSizeInput";
import { getBaseAsset, resolveCloseParams } from "./utils";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

export function MarketCloseModal({
  position,
  isLong,
  absQuantity,
  onClose,
  isOpen,
}: {
  position: Position;
  isLong: boolean;
  absQuantity: BN;
  onClose: () => void;
  isOpen: boolean;
}) {
  const { t } = useTranslation();
  const { closePosition } = useMarketClosePosition(position);
  const priceData = useVenuePrice(position.symbol, position.venue);
  const market = useMarket(position.symbol);
  const [sizePercent, setSizePercent] = useState(100);
  const [typedQuantity, setTypedQuantity] = useState<bigint | undefined>();
  // Every opening starts from a fresh 100 % size: nothing typed in an earlier
  // opening may decide what this one signs.
  const [opening, setOpening] = useState({ isOpen, count: 0 });
  if (opening.isOpen !== isOpen) {
    setOpening({ isOpen, count: opening.count + (isOpen ? 1 : 0) });
    if (isOpen) {
      setSizePercent(100);
      setTypedQuantity(undefined);
    }
  }
  const skipClosePositionConfirm = useUserPreferencesStore(
    (state) => state.skipClosePositionConfirm,
  );
  const setSkipClosePositionConfirm = useUserPreferencesStore(
    (state) => state.setSkipClosePositionConfirm,
  );

  const markPrice = priceData?.price ?? 0;
  const baseAsset = useMemo(() => getBaseAsset(position.symbol), [position.symbol]);
  const qtyPrecision = market?.quantityPrecision ?? 8;

  const closeParams = useMemo(
    () => resolveCloseParams(absQuantity, sizePercent, qtyPrecision, typedQuantity),
    [absQuantity, sizePercent, qtyPrecision, typedQuantity],
  );

  const { mutateAsync: handleConfirm, isPending } = useMutation({
    mutationFn: async () => {
      if (!closeParams.isValid) return;
      const input = {
        symbol: position.symbol,
        market: marketIDFromPosition(position),
        orderType: "MARKET" as const,
        side: isLong ? ("SELL" as const) : ("BUY" as const),
        quantity: closeParams.quantity,
        closePosition: closeParams.isFullClose,
        reduceOnly: !closeParams.isFullClose,
      };
      if (await closePosition(input, t("Submit market close order"))) {
        onClose();
      }
    },
  });
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-center">
            {t("Market Close")}
          </DialogTitle>
          <DialogDescription className="text-center text-content-muted text-sm">
            {t("This will attempt to immediately close the position.")}
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 space-y-4 pb-0">
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span className="text-content-secondary">
                {t("Price")}
              </span>
              <span className=" text-content text-[12px]">
                {t("Market")}
              </span>
            </div>

            <div className="flex justify-between text-[12px]">
              <span className="text-content-secondary">
                {t("Close Size")}
              </span>
              <span className=" text-content text-[12px]">
                {closeParams.displayQuantity} {baseAsset}
              </span>
            </div>
          </div>

          <CloseSizeInput
            key={opening.count}
            absQuantity={absQuantity}
            markPrice={markPrice}
            baseAsset={baseAsset}
            onValueChange={(_v, pct, typed) => {
              setSizePercent(pct);
              setTypedQuantity(typed);
            }}
          />
          <SkipConfirmCheckbox
            checked={skipClosePositionConfirm}
            onCheckedChange={setSkipClosePositionConfirm}
          />
          <AuthGuardButton className="w-full">
            <Button
              type="button"
              onClick={() => handleConfirm()}
              disabled={isPending || !closeParams.isValid}
              isLoading={isPending}
              className="w-full py-2.5 font-bold"
            >
              {t(
                closeParams.exceedsPosition
                  ? "Amount exceeds position size"
                  : "Market Close",
              )}
            </Button>
          </AuthGuardButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
