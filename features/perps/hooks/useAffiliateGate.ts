import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getUserReferralSummary, normalizeReferralCode } from "@/features/perps/api/referrals";
import { partner, publicEnvironment } from "@/features/perps/config/partners";
import { useActiveAddress } from "@/features/perps/hooks/useActiveAddress";
import { verifyAffiliateCode } from "@/features/perps/hooks/useAffiliateCodeStatus";
import { ownsReferralCode } from "../lib/referralOwner";
import { useAffiliateGateStore } from "@/features/perps/stores/affiliateGateStore";

export const AFFILIATE_SUMMARY_STALE_TIME_MS = 60_000;

/** Check referral status; opening orders request a fresh result by default. */
export async function verifyAffiliateReferral(queryClient: QueryClient, address: string, affiliateId: string, staleTime = 0): Promise<void> {
  if (!affiliateId) return;
  const creator = await verifyAffiliateCode(queryClient, affiliateId);
  if (ownsReferralCode(address, affiliateId, creator)) return;
  try {
    const summary = await queryClient.fetchQuery({
      queryKey: ["referralSummary", partner.id, address],
      queryFn: ({ signal }) => getUserReferralSummary(partner.id, address, signal),
      staleTime,
    });
    if (ownsReferralCode(address, affiliateId, creator, summary.createdCode?.code)) return;
    if (normalizeReferralCode(summary.linkedCode?.code) === affiliateId) return;
  } catch {
    useAffiliateGateStore.getState().request(address);
    throw new Error("Unable to verify the affiliate referral code");
  }
  useAffiliateGateStore.getState().request(address);
  throw new Error("Join the affiliate referral code before trading");
}

export function useAffiliateGate(staleTime = 0) {
  const queryClient = useQueryClient();
  const address = useActiveAddress();
  return useCallback(async () => {
    const affiliateId = publicEnvironment.affiliateId;
    if (!affiliateId) return;
    if (!address) throw new Error("Sign in required");
    await verifyAffiliateReferral(queryClient, address, affiliateId, staleTime);
  }, [address, queryClient, staleTime]);
}
