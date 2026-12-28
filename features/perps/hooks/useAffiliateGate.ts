import { resolveCurrentPartnerChainKey } from "../config/constants";
import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getUserReferralSummary, normalizeReferralCode, type UserReferralSummaryResponse } from "@/features/perps/api/referrals";
import { partner, publicEnvironment } from "@/features/perps/config/partners";
import { useActiveAddress } from "@/features/perps/hooks/useActiveAddress";
import { verifyAffiliateCode } from "@/features/perps/hooks/useAffiliateCodeStatus";
import { ownsReferralCode } from "../lib/referralOwner";
import { useAffiliateGateStore } from "@/features/perps/stores/affiliateGateStore";

export function referralSummaryQuery(address: string) {
  return {
    queryKey: ["referralSummary", resolveCurrentPartnerChainKey(), address.toLowerCase()] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => getUserReferralSummary(partner.id, address, signal),
    staleTime: 0,
  };
}

/** Referral links are permanent. Any existing link satisfies the trading check. */
export async function verifyAffiliateReferral(
  queryClient: QueryClient, address: string, affiliateId: string, purpose: "login" | "order" = "order",
): Promise<void> {
  if (!affiliateId) return;
  const query = referralSummaryQuery(address);
  const creator = await verifyAffiliateCode(queryClient, affiliateId, purpose === "login" ? 0 : undefined);
  if (resolveCurrentPartnerChainKey() !== query.queryKey[1]) throw new Error("Network changed. Please try again.");
  if (ownsReferralCode(address, affiliateId, creator)) return;
  try {
    // Reuse a confirmed link for login. Orders check the current server record.
    const cached = queryClient.getQueryState<UserReferralSummaryResponse>(query.queryKey);
    const confirmed = cached?.status === "success" && cached.data?.linkedCode;
    const summary = await queryClient.fetchQuery({
      ...query, staleTime: purpose === "login" && confirmed ? Infinity : 0,
    });
    if (resolveCurrentPartnerChainKey() !== query.queryKey[1]) throw new Error("Network changed.");
    if (ownsReferralCode(address, affiliateId, creator, summary.createdCode?.code)) return;
    if (normalizeReferralCode(summary.linkedCode?.code)) return;
  } catch {
    useAffiliateGateStore.getState().request(address);
    throw new Error("Unable to verify the affiliate referral code");
  }
  useAffiliateGateStore.getState().request(address);
  throw new Error("Link your referral code before submitting an order.");
}

export function useAffiliateGate() {
  const queryClient = useQueryClient();
  const address = useActiveAddress();
  return useCallback(async () => {
    const affiliateId = publicEnvironment.affiliateId;
    if (!affiliateId) return;
    if (!address) throw new Error("Sign in required");
    await verifyAffiliateReferral(queryClient, address, affiliateId);
  }, [address, queryClient]);
}
