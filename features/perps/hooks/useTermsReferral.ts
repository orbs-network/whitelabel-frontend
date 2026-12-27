import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useConfig } from "wagmi";
import { getAccount, signTypedData } from "wagmi/actions";
import type { Address } from "viem";
import { getUserReferralSummary, linkReferralCode, normalizeReferralCode } from "@/features/perps/api/referrals";
import { partner, publicEnvironment } from "@/features/perps/config/partners";
import { getWalletConnectionVersion } from "@/features/perps/lib/walletDisconnect";
import { buildLinkReferralCodeTypedData } from "@/features/perps/utils/signing";
import { ownsReferralCode } from "../lib/referralOwner";
import { useAffiliateCodeStatus, verifyAffiliateCode } from "./useAffiliateCodeStatus";
import { AFFILIATE_SUMMARY_STALE_TIME_MS } from "./useAffiliateGate";

export interface TermsReferralState {
  status: "none" | "owner" | "loading" | "error" | "linked" | "mismatch" | "unlinked";
  linkedCode: string;
}

export function useTermsReferral(address: Address, code: string) {
  const config = useConfig();
  const queryClient = useQueryClient();
  const { creatorAddress } = useAffiliateCodeStatus();
  const owner = ownsReferralCode(address, code, creatorAddress);
  const summaryKey = ["referralSummary", partner.id, address] as const;
  const summary = useQuery({
    queryKey: summaryKey,
    queryFn: ({ signal }) => getUserReferralSummary(partner.id, address, signal),
    enabled: !!code && !owner,
    staleTime: AFFILIATE_SUMMARY_STALE_TIME_MS,
    retry: 1,
  });

  const linkedCode = normalizeReferralCode(summary.data?.linkedCode?.code);
  function getStatus(): TermsReferralState["status"] {
    if (!code) return "none";
    if (owner) return "owner";
    if (summary.isError) return "error";
    if (!summary.isSuccess) return "loading";
    if (ownsReferralCode(address, code, creatorAddress, summary.data.createdCode?.code)) return "owner";
    if (!linkedCode) return "unlinked";
    if (publicEnvironment.affiliateId && linkedCode !== code) return "mismatch";
    return "linked";
  }

  async function signAndLink(chainId: number, isCurrent: () => boolean) {
    const version = getWalletConnectionVersion();
    function assertCurrentWallet() {
      const account = getAccount(config);
      if (!isCurrent() || !account.isConnected || account.address !== address ||
          account.chainId !== chainId || version !== getWalletConnectionVersion()) {
        throw new Error("Wallet changed while linking referral");
      }
    }

    const creator = await verifyAffiliateCode(queryClient, publicEnvironment.affiliateId, 0);
    assertCurrentWallet();
    if (ownsReferralCode(address, code, creator, summary.data?.createdCode?.code)) return "owner";
    const timestamp = Date.now();
    const signature = await signTypedData(config, {
      ...buildLinkReferralCodeTypedData({
        user: address, partnerId: partner.id, code, timestamp: BigInt(timestamp), chainId,
      }),
      account: address,
    });
    assertCurrentWallet();
    try {
      await linkReferralCode({ partnerId: partner.id, user: address, code, timestamp, signature });
    } finally {
      // A lost response can still mean the backend recorded the link.
      void queryClient.invalidateQueries({ queryKey: summaryKey });
    }
    assertCurrentWallet();
    return "linked";
  }

  function retry() {
    void summary.refetch();
  }

  return { status: getStatus(), linkedCode, signAndLink, retry, retrying: summary.isFetching } as const;
}
