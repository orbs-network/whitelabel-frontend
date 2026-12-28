import { Button } from "@/components/ui/button";
import { getCollateralSymbol } from "@/features/perps/utils/collateralDisplay";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useAccount } from "wagmi";
import { Plus } from "lucide-react";
import { AuthGuardButton } from "./AuthGuardButton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useTargetChain } from "@/features/perps/hooks/useTargetChain";
import { useAppQueryParams } from "@/features/perps/hooks/useAppQueryParams";
import { DepositForm } from "./deposit/DepositForm";

interface DepositModalProps {
  trigger?: ReactNode;
}

export function DepositModal({ trigger }: DepositModalProps) {
  const { t } = useTranslation();
  const { address: walletAddress } = useAccount();
  const { sharedSession, viewerAddress } = useAppQueryParams();
  const [open, setOpen] = useState(false);
  const targetChain = useTargetChain();
  const renderSubmit = useCallback(
    (button: ReactNode) => <AuthGuardButton>{button}</AuthGuardButton>,
    [],
  );

  // Deposits require an on-chain wallet — not available in shared session mode.
  if (sharedSession || (!walletAddress && viewerAddress)) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button unstyled className="flex h-full items-center gap-1 rounded-lg border border-[var(--perps-button-primary-border)] bg-[var(--perps-button-primary-bg)] px-2.5 py-1.5 text-[13px] font-medium text-content-inverse transition-all hover:bg-[var(--perps-button-primary-bg-hover)]">
            <Plus size={12} />
            {t("Deposit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("Deposit {{collateralSymbol}} from", { collateralSymbol: getCollateralSymbol() })} {targetChain?.name}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("Deposit {{collateralSymbol}} into the trading platform", { collateralSymbol: getCollateralSymbol() })}
          </DialogDescription>
        </DialogHeader>

        <DepositForm
          onDepositSuccess={() => setOpen(false)}
          renderSubmit={renderSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}
