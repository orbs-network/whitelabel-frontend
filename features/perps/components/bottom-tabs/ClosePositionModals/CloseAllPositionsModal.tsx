import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AuthGuardButton } from "@/features/perps/components/AuthGuardButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import {
  useCloseAllPositions,
  type CloseAllMethod,
} from "@/features/perps/hooks/mutations/useClosePosition";

export function CloseAllPositionsModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [method, setMethod] = useState<CloseAllMethod>("limit-mid");
  const { mutate: closeAll, isPending } = useCloseAllPositions();

  const confirmLabel =
    method === "market" ? "Confirm Market Close" : "Confirm Limit Close at Mid";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()} className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-center">
            {t("Confirm Close All")}</DialogTitle>
          <DialogDescription className="text-center text-content-muted text-[13px]">
            {t("This will close all your positions and cancel their associated TP/SL orders.")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <Checkbox
              checked={method === "market"}
              onCheckedChange={() => setMethod("market")}
              className="h-4 w-4"
            />
            <span className="text-sm text-content">{t("Market Close")}</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <Checkbox
              checked={method === "limit-mid"}
              onCheckedChange={() => setMethod("limit-mid")}
              className="h-4 w-4"
            />
            <span className="text-sm text-content">
              {t("Limit Close at Mid Price")}</span>
          </label>

          <div className="pt-4">
            <AuthGuardButton className="w-full">
              <Button
                type="button"
                onClick={() => closeAll({ method, onSuccess: onClose })}
                disabled={isPending}
                isLoading={isPending}
                className="w-full py-2.5 font-bold"
              >
                {t(isPending ? "Closing..." : confirmLabel)}
              </Button>
            </AuthGuardButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
