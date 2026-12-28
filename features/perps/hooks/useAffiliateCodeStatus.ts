import { resolveCurrentPartnerChainKey } from "../config/constants";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { checkReferralCode } from "@/features/perps/api/referrals";
import { partner, publicEnvironment } from "@/features/perps/config/partners";
import { isPartnerApprovalPending } from "@/features/perps/config/partners/availability";

const AFFILIATE_CODE_STALE_TIME_MS = 60_000;

export function affiliateCodeQuery(code: string) {
  return {
    queryKey: ["affiliateCode", resolveCurrentPartnerChainKey(), code] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => checkReferralCode(partner.id, code, signal),
    staleTime: AFFILIATE_CODE_STALE_TIME_MS,
    retry: 1,
  };
}

export async function verifyAffiliateCode(
  queryClient: QueryClient, code: string, staleTime = AFFILIATE_CODE_STALE_TIME_MS,
): Promise<string | undefined> {
  if (!code) return;
  const result = await queryClient.fetchQuery({ ...affiliateCodeQuery(code), staleTime });
  if (!result.valid) throw new Error("Affiliate referral code is pending");
  return result.creatorAddress;
}

export function useAffiliateCodeStatus() {
  const code = publicEnvironment.affiliateId;
  const query = useQuery({
    ...affiliateCodeQuery(code),
    enabled: !!code && !isPartnerApprovalPending(),
    refetchInterval: (current) => current.state.status === "success" && current.state.data?.valid ? false : 30_000,
  });
  const status = !code ? "unconfigured" : query.isError ? "error" :
    query.data?.valid === true ? "available" : query.data?.valid === false ? "pending" : "checking";
  const registrationSatisfied = status === "available" || status === "unconfigured";
  const creatorAddress = status === "available" ? query.data?.creatorAddress : undefined;
  return { status, registrationSatisfied, creatorAddress, reportedCreator: query.data?.creatorAddress, refetch: query.refetch } as const;
}
