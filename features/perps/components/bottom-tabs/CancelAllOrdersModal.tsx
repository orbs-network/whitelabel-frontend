import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AuthGuardButton } from "@/features/perps/components/AuthGuardButton";
import { Button } from "@/components/ui/button";
import { useCancelAllOrders } from "@/features/perps/hooks/mutations/useCancelOrder";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

export function CancelAllOrdersModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { mutate: cancelAll, isPending } = useCancelAllOrders();

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()} className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-center">
            {t("Cancel All Orders")}</DialogTitle>
          <DialogDescription className="text-center text-content-muted text-[13px]">
            {t("This will cancel all your open orders.")}</DialogDescription>
        </DialogHeader>

        <div>
          <AuthGuardButton className="w-full">
            <Button
              type="button"
              onClick={() => cancelAll({ onSuccess: onClose })}
              disabled={isPending}
              isLoading={isPending}
              className="w-full py-2.5 font-bold"
            >
              {t(isPending ? "Cancelling..." : "Confirm Cancel All")}
            </Button>
          </AuthGuardButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
