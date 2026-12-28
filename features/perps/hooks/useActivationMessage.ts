import { useAccount } from "wagmi";
import { useTranslation } from "./useSafeTranslation";

export function useActivationMessage(reportedCreator?: string) {
  const { t } = useTranslation();
  const { address, isConnected } = useAccount();
  const isOwner = isConnected && !!address && reportedCreator?.toLowerCase() === address.toLowerCase();

  return {
    title: t("DEX activation pending"),
    description: isOwner
      ? t("Perps trading requires approval of your DEX ID and website. Check both in Launch under My platforms.")
      : t("Trading will be available soon."),
  };
}
