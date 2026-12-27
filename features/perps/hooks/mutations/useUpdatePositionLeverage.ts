import { failureReason } from "../../lib/failureReason";
import { changeLeverage, changeLeverageV2 } from "../../api/orders";
import { useAuthSession } from "../useAuthSession";
import { toast } from "sonner";
import { signLeverage, signLeverageV2 } from "../../utils/signing";
import { useMutation } from "@tanstack/react-query";
import { useMultiVenueCapabilities } from "../useMultiVenueCapabilities";
import { useUserAccount } from "../useUserAccount";

import { useActiveAddress } from "@/features/perps/hooks/useActiveAddress";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useSupportedChainId } from "../useSupportedChainId";
import type { MarketID } from "@/features/perps/types";
import { generateRequestId } from "@/features/perps/api/client";

export const useUpdatePositionLeverage = () => {
  const { t } = useTranslation();
  const address = useActiveAddress();
  const sessionKey = useAuthSession().sessionKey;
  const chainId = useSupportedChainId();
  const capabilities = useMultiVenueCapabilities();

  const { refetch: refetchUserAccount } = useUserAccount();
  return useMutation({
    mutationFn: async ({
      symbol,
      leverage: newLeverage,
      onSuccess,
      market,
    }: {
      symbol?: string | null;
      leverage?: number;
      onSuccess?: () => void;
      market?: MarketID;
    }) => {
      if (!address || !sessionKey) throw new Error("Sign in required");
      if (!chainId) throw new Error(t("Wallet chain is still loading"));
      if (!symbol) throw new Error("Symbol is required");
      if (!newLeverage) throw new Error("Leverage is required");

      const toastId = toast.loading(t("Modify request submitted"));

      try {
        const verified = market
          ? capabilities.enabled && capabilities.markets.some(({ market: candidate }) =>
              candidate.symbol === symbol && market.symbol === symbol &&
              candidate.venue === market.venue && candidate.venueSymbol === market.venueSymbol)
          : !capabilities.enabled;
        if (!capabilities.isFetched || capabilities.isError || !verified) {
          throw new Error(t("Trading availability could not be verified. Refresh and try again."));
        }
        const timestamp = BigInt(Date.now());
        if (market) {
          const signature = await signLeverageV2({
            sessionKey, chainId, user: address, market,
            leverage: BigInt(newLeverage), timestamp,
          });

          const response = await changeLeverageV2({
            requestId: generateRequestId(), user: address, market,
            leverage: String(newLeverage), timestamp: Number(timestamp), signature,
          });

          toast.success(t("Modified position"), { id: toastId, duration: 5_000 });
          await refetchUserAccount();
          onSuccess?.();
          return response;
        }
        const signature = await signLeverage({
          sessionKey,
          chainId,
          user: address,
          symbol,
          leverage: BigInt(newLeverage),
          timestamp,
        });

        const response = await changeLeverage({
          user: address,
          symbol,
          leverage: newLeverage,
          timestamp: Number(timestamp),
          signature,
        });

        toast.success(t("Modified position"), {
          id: toastId,
          duration: 5_000,
        });

        await refetchUserAccount();
        onSuccess?.();
        return response;
      } catch (err) {
        const rawMessage =
          err instanceof Error ? err.message : t("Failed to change leverage");
        const isMarginError = rawMessage.includes("INSUFFICIENT_MARGIN");
        const description = isMarginError
          ? t("Position does not have sufficient margin available to decrease leverage. To decrease leverage, deposit more collateral.")
          : failureReason(err) ?? t("Failed to change leverage");

        toast.error(t("Modify failed"), {
          id: toastId,
          description,
          duration: 6000,
        });
        throw err;
      }
    },
  });
};
