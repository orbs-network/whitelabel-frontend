import { failureReason } from "@/features/perps/lib/failureReason";
import { useEffect, useLayoutEffect, useRef } from "react";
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
import { partner, publicEnvironment } from "@/features/perps/config/partners";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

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
  const dismiss = useAffiliateGateStore(s => s.dismiss);
  const ready = referral.status === "none" || referral.status === "owner" || referral.status === "linked";
  const submit = useMutation({
    mutationFn: () => referral.signAndLink(chainId, () => active.current),
    onSuccess: (result) => {
      if (!active.current) return;
      if (result === "newly-linked") toast.success(t("Referral Code Linked"));
      useAffiliateGateStore.getState().complete();
    },
    onError: (error) => {
      if (active.current && error.message !== "Affiliate referral code is pending") {
        toast.error(t("Failed To Link Code"), { description: failureReason(error) });
      }
    },
  });

  // The lookup may finish before or after the user accepts the policies.
  useEffect(() => {
    if (open && accepted && ready && !submit.isPending) useAffiliateGateStore.getState().complete();
  }, [open, accepted, ready, submit.isPending]);

  if (!open) return null;
  if (!accepted) {
    return (
      <Dialog
        key="terms"
        open
        dismissible={import.meta.env.DEV}
        onOpenChange={next => { if (!next && import.meta.env.DEV) dismiss(); }}
      >
        <TermsAcceptanceForm
          onAccept={() => useFirstInteractionStore.getState().markTermsAccepted({ address, timestamp: Date.now() })}
          onDismiss={dismiss}
        />
      </Dialog>
    );
  }
  if (ready) return null;

  const lookupFailed = referral.status === "error";
  const loading = referral.status === "loading";
  const busy = submit.isPending || isSwitching;
  function handleAction() {
    if (lookupFailed) referral.retry();
    else if (referral.status === "unlinked") {
      if (shouldSwitchChain) void switchToSupportedChain();
      else submit.mutate();
    }
  }
  return (
    <Dialog key="activation" open dismissible={!busy} onOpenChange={next => { if (!next && !busy) dismiss(); }}>
      <DialogContent showCloseButton={!busy} className="gap-5 p-6 sm:p-8">
        <DialogTitle className="break-words text-center">
          {loading || lookupFailed ? t("Enable Trading") : t("Activate trading on {{dex}}", { dex: partner.name })}
        </DialogTitle>
        <DialogDescription aria-live="polite" className="break-words text-center">
          {loading ? t("Loading...") : lookupFailed ? t("Unable to verify the referral code. Please retry.") :
            t("Sign once in your wallet to permanently link it to the DEX owner’s referral code {{code}}.", { code: publicEnvironment.affiliateId })}
        </DialogDescription>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button variant="secondary" disabled={busy} onClick={dismiss}>{t("Cancel")}</Button>
          <Button
            onClick={handleAction}
            isLoading={busy || loading}
            disabled={busy || loading || (lookupFailed ? referral.retrying : !walletChainId)}
          >
            {loading ? t("Loading...") : lookupFailed ? t("Retry") : shouldSwitchChain ? `${t("Switch to")} ${switchChainName}` : t("Sign")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
