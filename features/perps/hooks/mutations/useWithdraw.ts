import { failureReason } from "@/features/perps/lib/failureReason";
import { getCollateralSymbol } from "@/features/perps/utils/collateralDisplay";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthSession } from "../useAuthSession";
import { useUserAccount } from "../useUserAccount";
import { requestWithdrawal } from "@/features/perps/api/user";
import { generateRequestId } from "@/features/perps/api/client";
import { signWalletWithdrawal, signWithdrawal } from "@/features/perps/utils/signing";
import { toast } from "sonner";
import { useUSDCBalance } from "./useDeposit";
import { useActiveAddress } from "@/features/perps/hooks/useActiveAddress";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useSupportedChainId } from "../useSupportedChainId";
import {
  MAX_WITHDRAWAL_AMOUNT,
  MIN_WITHDRAWAL_AMOUNT,
} from "@/features/perps/config/constants";
import { useConfig } from "wagmi";
import { LEGACY_HEDGER_ACCOUNT_QUERY_KEY } from "../useLegacyHedgerAccount";
import { HEDGER_ACCOUNTING_QUERY_KEY } from "../useHedgerAccounting";

export function useWithdraw() {
  const wagmiConfig = useConfig();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const address = useActiveAddress();
  const sessionKey = useAuthSession().sessionKey;
  const chainId = useSupportedChainId();
  const { refetch: refetchUserData } = useUserAccount();
  const { refetch: refetchUSDCBalance } = useUSDCBalance();

  return useMutation({
    mutationFn: async ({
      amount,
      isMax,
      onSuccess,
      isHedger,
      isLegacyUser,
    }: {
      amount: bigint;
      isMax?: boolean;
      onSuccess: () => void;
      isHedger?: boolean;
      isLegacyUser?: boolean;
    }) => {
      if (isLegacyUser && !isHedger) throw new Error("Previous user funds require the hedger wallet");
      const isTreasury = isHedger && !isLegacyUser;
      if (!address) throw new Error("Sign in required");
      if (!isHedger && !sessionKey) throw new Error("Sign in required");
      if (!chainId) throw new Error(t("Wallet chain is still loading"));
      if (amount < 0n || (amount === 0n && (isTreasury || !isMax))) throw new Error("Invalid amount");

      const toastId = toast.loading(t("Requesting withdrawal..."));
      const serverRequestId = generateRequestId();

      try {
        const timestamp = BigInt(Date.now());
        const withdrawAmount = amount;
        const requestIsMax = isMax ?? false;
        if (!requestIsMax && withdrawAmount < MIN_WITHDRAWAL_AMOUNT) {
          throw new Error(t("Minimum $2"));
        }
        if (!isTreasury && withdrawAmount > MAX_WITHDRAWAL_AMOUNT) {
          throw new Error(t("Maximum withdrawal is 10000 {{collateralSymbol}}", { collateralSymbol: getCollateralSymbol() }));
        }

        const signature = isTreasury
          ? await signWalletWithdrawal({
              config: wagmiConfig,
              chainId,
              user: address,
              recipient: address,
              amount: withdrawAmount,
              isMax: requestIsMax,
              timestamp,
            })
          : await signWithdrawal({
              config: wagmiConfig,
              chainId,
              user: address,
              recipient: address,
              amount: withdrawAmount,
              isMax: requestIsMax,
              ...(isLegacyUser ? { isLegacyUser: true } : {}),
              timestamp,
            });

        const result = await requestWithdrawal({
          requestId: serverRequestId,
          user: address,
          amount: withdrawAmount.toString(),
          isMax: requestIsMax,
          ...(isLegacyUser ? { isLegacyUser: true } : {}),
          timestamp: Number(timestamp),
          signature,
        });

        onSuccess();
        const feeOnly = !isTreasury && requestIsMax && withdrawAmount === 0n;
        await Promise.allSettled([
          isHedger
            ? queryClient.invalidateQueries({
                queryKey: isLegacyUser ? LEGACY_HEDGER_ACCOUNT_QUERY_KEY : HEDGER_ACCOUNTING_QUERY_KEY,
              })
            : refetchUserData(),
          refetchUSDCBalance(),
        ]);
        toast.success(feeOnly ? t("Balance cleared") : t("Withdrawal approved!"), {
          id: toastId,
          description: feeOnly
            ? t("Your remaining balance covered the fee. No funds will be sent to your wallet.")
            : result?.status === "EXECUTED" ? t("Withdrawal completed.")
            : t("Withdrawals are released after a 24-hour security delay."),
          duration: Infinity,
          closeButton: true,
        });
      } catch (err) {
        const message = t("Withdrawal failed");
        toast.error(message, { description: failureReason(err), id: toastId, duration: 6000 });
        throw err;
      }
    },
  });
}
