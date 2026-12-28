import { failureReason } from "@/features/perps/lib/failureReason";
import { useLayoutEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { useAffiliateCodeStatus } from "@/features/perps/hooks/useAffiliateCodeStatus";
import { useCurrentPartnerChain } from "@/features/perps/hooks/useCurrentPartnerChain";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useSwitchToSupportedChain } from "@/features/perps/hooks/useSwitchToSupportedChain";
import { useTermsReferral } from "@/features/perps/hooks/useTermsReferral";
import { useAffiliateGateStore } from "@/features/perps/stores/affiliateGateStore";
import { hasAcceptedTermsInState, useFirstInteractionStore } from "@/features/perps/stores/firstInteractionStore";
import { TermsAcceptanceForm } from "./TermsAcceptanceForm";
import { Dialog } from "@/components/ui/dialog";

export function TermsAcceptanceModal() {
  const { address, status } = useAccount();
  const { chainId } = useCurrentPartnerChain();
  const { registrationSatisfied } = useAffiliateCodeStatus();
  if (!address || status !== "connected" || !registrationSatisfied) return null;

  return <WalletTerms key={`${address}:${chainId}`} address={address} chainId={chainId} />;
}

function WalletTerms({ address, chainId }: { address: Address; chainId: number }) {
  const { t } = useTranslation();
  const { chainId: walletChainId } = useAccount();
  const { isSwitching, shouldSwitchChain, switchChainName, switchToSupportedChain } = useSwitchToSupportedChain();
  const accepted = useFirstInteractionStore((s) => hasAcceptedTermsInState(s.termsAcceptances, address));
  // Order failures can require re-enabling, but only an explicit Enable Trading opens the dialog.
  const open = useAffiliateGateStore((s) => s.requestedFor === address.toLowerCase() && !!s.continuation);
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      const gate = useAffiliateGateStore.getState();
      if (gate.requestedFor === address.toLowerCase()) gate.dismiss();
    };
  }, [address]);

  const referral = useTermsReferral(address, open);
  const dismiss = () => {
    if (open) useAffiliateGateStore.getState().dismiss();
  };
  const submit = useMutation({
    mutationFn: async () => {
      if (referral.status === "unlinked") {
        return referral.signAndLink(chainId, () => active.current);
      }
      return referral.status;
    },
    onSuccess: (submittedStatus) => {
      if (!active.current) return;
      if (!accepted) {
        useFirstInteractionStore.getState().markTermsAccepted({ address, timestamp: Date.now() });
        toast.success(t("Terms accepted"));
      } else if (submittedStatus === "newly-linked") {
        toast.success(t("Referral Code Linked"));
      }
      if (open) {
        const gate = useAffiliateGateStore.getState();
        if (submittedStatus === "none" || submittedStatus === "owner" ||
            submittedStatus === "newly-linked" || submittedStatus === "linked") gate.complete();
        else gate.dismiss();
      }
    },
    onError: (error) => {
      if (active.current && error.message !== "Affiliate referral code is pending") {
        toast.error(t("Failed To Link Code"), { description: failureReason(error) });
      }
    },
  });

  const needsLink = referral.status === "unlinked";
  const lookupFailed = referral.status === "error";
  const busy = submit.isPending || isSwitching;
  const switchBeforeSigning = needsLink && shouldSwitchChain;
  const canClose = (accepted || import.meta.env.DEV) && !busy;
  function handleOpenChange(next: boolean) {
    if (!next && canClose) dismiss();
  }
  return (
    <Dialog dismissible={canClose} open={open} onOpenChange={handleOpenChange}>
      {open && <TermsAcceptanceForm
        accepted={accepted}
        canClose={canClose}
        referral={referral}
        switchChainName={switchBeforeSigning ? switchChainName : undefined}
        pending={busy}
        disabled={(lookupFailed && referral.retrying) || (needsLink && !walletChainId)}
        onSubmit={() => {
          if (lookupFailed) referral.retry();
          else if (switchBeforeSigning) void switchToSupportedChain();
          else submit.mutate();
        }}
        onDismiss={dismiss}
      />}
    </Dialog>
  );
}
