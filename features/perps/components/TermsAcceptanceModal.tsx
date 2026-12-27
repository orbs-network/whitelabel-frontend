import { failureReason } from "@/features/perps/lib/failureReason";
import { useLayoutEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@/features/perps/hooks/useRoute";
import { toast } from "sonner";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { normalizeReferralCode } from "@/features/perps/api/referrals";
import { publicEnvironment } from "@/features/perps/config/partners";
import { useAffiliateCodeStatus } from "@/features/perps/hooks/useAffiliateCodeStatus";
import { useAuth } from "@/features/perps/hooks/useAuth";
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
  const location = useLocation();
  if (!address || status !== "connected" || !registrationSatisfied) return null;

  const urlCode = normalizeReferralCode(new URLSearchParams(location.search).get("ref"));
  const code = publicEnvironment.affiliateId || (/^[A-Z0-9_-]{1,30}$/.test(urlCode) ? urlCode : "");
  return <WalletTerms key={`${address}:${chainId}:${code}`} address={address} code={code} chainId={chainId} />;
}

function WalletTerms({ address, code, chainId }: { address: Address; code: string; chainId: number }) {
  const { t } = useTranslation();
  const { chainId: walletChainId } = useAccount();
  const { logout, isDisconnecting } = useAuth();
  const { isSwitching, shouldSwitchChain, switchChainName, switchToSupportedChain } = useSwitchToSupportedChain();
  const accepted = useFirstInteractionStore((s) => hasAcceptedTermsInState(s.termsAcceptances, address));
  const gateRequested = useAffiliateGateStore((s) => s.requestedFor === address.toLowerCase());
  const referral = useTermsReferral(address, code);
  const urlReferral = !!code && !publicEnvironment.affiliateId;
  const navigate = useNavigate();
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      const gate = useAffiliateGateStore.getState();
      if (gate.requestedFor === address.toLowerCase()) gate.dismiss();
    };
  }, [address]);

  const open = !accepted || gateRequested || urlReferral;
  const clearUrlReferral = () => {
    if (!urlReferral) return;
    const url = new URL(window.location.href);
    if (normalizeReferralCode(url.searchParams.get("ref")) !== code) return;
    url.searchParams.delete("ref");
    navigate(url.pathname + url.search + url.hash, { replace: true });
  };

  const dismiss = () => {
    if (gateRequested) useAffiliateGateStore.getState().dismiss();
    if (accepted) clearUrlReferral();
    else void logout();
  };
  const submit = useMutation({
    mutationFn: async () => {
      if (referral.status === "unlinked") {
        const result = await referral.signAndLink(chainId, () => active.current);
        if (result === "owner") return "owner";
      }
      return referral.status;
    },
    onSuccess: (submittedStatus) => {
      if (!active.current) return;
      if (!accepted) {
        useFirstInteractionStore.getState().markTermsAccepted({ address, timestamp: Date.now() });
        toast.success(t("Terms accepted"));
      } else if (submittedStatus === "unlinked") {
        toast.success(t("Referral Code Linked"));
      }
      clearUrlReferral();
      if (gateRequested) {
        const gate = useAffiliateGateStore.getState();
        if (submittedStatus === "owner" || submittedStatus === "unlinked" || submittedStatus === "linked") gate.complete();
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
  const busy = submit.isPending || isSwitching || isDisconnecting;
  const switchBeforeSigning = needsLink && shouldSwitchChain;
  return (
    <Dialog dismissible={accepted && !busy} open={open} onOpenChange={(next) => { if (!next && accepted && !busy) dismiss(); }}>
      {open && <TermsAcceptanceForm
        accepted={accepted}
        referral={referral}
        code={code}
        switchChainName={switchBeforeSigning ? switchChainName : undefined}
        pending={busy}
        disabled={(lookupFailed && referral.retrying) || (needsLink && !walletChainId)}
        onSubmit={() => {
          if (lookupFailed) referral.retry();
          else if (switchBeforeSigning) void switchToSupportedChain();
          else submit.mutate();
        }}
        onDismiss={dismiss}
        onSkipReferral={urlReferral && !accepted && referral.status !== "linked" && referral.status !== "owner" ? clearUrlReferral : undefined}
      />}
    </Dialog>
  );
}
