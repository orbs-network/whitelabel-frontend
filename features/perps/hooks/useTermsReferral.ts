import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useConfig } from "wagmi";
import { getAccount, signTypedData } from "wagmi/actions";
import type { Address } from "viem";
import { linkReferralCode, normalizeReferralCode } from "@/features/perps/api/referrals";
import { partner, publicEnvironment } from "@/features/perps/config/partners";
import { getWalletConnectionVersion } from "@/features/perps/lib/walletDisconnect";
import { buildLinkReferralCodeTypedData } from "@/features/perps/utils/signing";
import { ownsReferralCode } from "../lib/referralOwner";
import { useAffiliateCodeStatus, verifyAffiliateCode } from "./useAffiliateCodeStatus";
import { referralSummaryQuery } from "./useAffiliateGate";

export interface TermsReferralState {
  status: "none" | "owner" | "loading" | "error" | "linked" | "unlinked";
  linkedCode: string;
}

export function useTermsReferral(address: Address, enabled = true) {
  const code = publicEnvironment.affiliateId;
  const config = useConfig();
  const queryClient = useQueryClient();
  const { creatorAddress } = useAffiliateCodeStatus();
  const owner = ownsReferralCode(address, code, creatorAddress);
  const summaryQuery = referralSummaryQuery(address);
  const summary = useQuery({
    ...summaryQuery,
    enabled: enabled && !!code && !owner,
    staleTime: query => query.state.data?.linkedCode?.code ||
      ownsReferralCode(address, code, creatorAddress, query.state.data?.createdCode?.code)
      ? Infinity : 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const linkedCode = normalizeReferralCode(summary.data?.linkedCode?.code);
  function getStatus(): TermsReferralState["status"] {
    if (!code) return "none";
    if (owner) return "owner";
    if (summary.isError) return "error";
    if (!summary.isSuccess) return "loading";
    if (ownsReferralCode(address, code, creatorAddress, summary.data.createdCode?.code)) return "owner";
    if (!linkedCode) return "unlinked";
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

    const creator = await verifyAffiliateCode(queryClient, code, 0);
    assertCurrentWallet();
    if (ownsReferralCode(address, code, creator)) return "owner";
    // The wallet may have linked elsewhere while the dialog was open.
    const current = await queryClient.fetchQuery(summaryQuery);
    assertCurrentWallet();
    if (ownsReferralCode(address, code, creator, current.createdCode?.code)) return "owner";
    if (normalizeReferralCode(current.linkedCode?.code)) return "linked";
    const timestamp = Date.now();
    const signature = await signTypedData(config, {
      ...buildLinkReferralCodeTypedData({
        user: address, partnerId: partner.id, code, timestamp: BigInt(timestamp), chainId,
      }),
      account: address,
    });
    assertCurrentWallet();
    try {
      const link = await linkReferralCode({ partnerId: partner.id, user: address, code, timestamp, signature });
      queryClient.setQueryData(summaryQuery.queryKey, {
        ...current, linkedCode: { code, linkedAt: link.linkedAt, referrerAddress: link.referrerAddress },
      });
    } catch (error) {
      // A lost response can still mean the backend recorded the link.
      void queryClient.invalidateQueries({ queryKey: summaryQuery.queryKey });
      throw error;
    }
    assertCurrentWallet();
    return "newly-linked";
  }

  function retry() {
    void summary.refetch();
  }

  return { status: getStatus(), linkedCode, signAndLink, retry, retrying: summary.isFetching } as const;
}
