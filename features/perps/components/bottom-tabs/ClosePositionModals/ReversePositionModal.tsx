import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AuthGuardButton } from "@/features/perps/components/AuthGuardButton";
import { Button } from "@/components/ui/button";
import { SkipConfirmCheckbox } from "@/features/perps/components/skip-confirm-checkbox";
import { useReversePosition } from "@/features/perps/hooks/mutations/useClosePosition";
import { useUserPreferencesStore } from "@/features/perps/stores/userPreferencesStore";
import type { Position } from "@/features/perps/types";
import { fromScaledQuantity } from "@/features/perps/utils/formatting";
import { getBaseAsset } from "./utils";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

export function ReversePositionModal({
  position,
  isLong,
  onClose,
  isOpen,
}: {
  position: Position;
  isLong: boolean;
  onClose: () => void;
  isOpen: boolean;
}) {
  const { t } = useTranslation();
  const { mutateAsync: reversePosition, isPending } = useReversePosition();
  const skipClosePositionConfirm = useUserPreferencesStore(
    (state) => state.skipClosePositionConfirm,
  );
  const setSkipClosePositionConfirm = useUserPreferencesStore(
    (state) => state.setSkipClosePositionConfirm,
  );
  const absQuantity =
    position.quantity > 0n ? position.quantity : -position.quantity;
  const baseAsset = getBaseAsset(position.symbol);
  const nextDirection = isLong ? "Short" : "Long";

  async function handleConfirm() {
    try {
      await reversePosition(position);
      onClose();
    } catch {
      // Toast/error ownership lives in useReversePosition.
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-center">
            {t("Reverse Position")}
          </DialogTitle>
          <DialogDescription className="text-center text-content-muted text-sm">
            {t(
              "This will close the current position and open the same size in the opposite direction.",
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span className="text-content-secondary">
                {t("Price")}
              </span>
              <span className="text-content text-[12px]">
                {t("Market")}
              </span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span className="text-content-secondary">
                {t("Size")}
              </span>
              <span className="text-content">
                {fromScaledQuantity(absQuantity)} {baseAsset}
              </span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span className="text-content-secondary">
                {t("New Direction")}
              </span>
              <span className="text-content">
                {t(nextDirection)}
              </span>
            </div>
          </div>

          <SkipConfirmCheckbox
            checked={skipClosePositionConfirm}
            onCheckedChange={setSkipClosePositionConfirm}
          />
          <AuthGuardButton className="w-full" canOpenPosition>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={isPending}
              isLoading={isPending}
              className="w-full py-2.5"
            >
              {t("Reverse")}
            </Button>
          </AuthGuardButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
