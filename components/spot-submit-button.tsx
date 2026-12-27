"use client";

import { useConnection, useSwitchChain } from "wagmi";
import { Button } from "@/components/ui/button";
import { useWalletConnectModal } from "@/features/wallet-connection/provider";
import { DEFAULT_CHAIN_ID } from "@/lib/consts";
import { toast } from "sonner";
import { getNetworkLabel } from "@/components/network-label";
import { useTranslations } from "@/lib/use-translations";
import { useSpotPartnerChains } from "@/lib/hooks/use-spot-partner-chains";

export type SubmitButtonBaseProps = {
  onClick: () => void;
  isLoading: boolean;
  text: string;
  chainId?: number;
  disabled?: boolean;
};

export const SubmitButtonBase = ({
  onClick,
  isLoading,
  text,
  chainId,
  disabled,
}: SubmitButtonBaseProps) => {
  const { chains: supportedChains, isLoading: networksLoading, isError: networksError } = useSpotPartnerChains();
  const t = useTranslations();
  const networkUnavailableMessage = networksLoading ? t("Loading networks…") : networksError ? t("Networks unavailable") : t("No supported networks");
  const {
    address,
    chainId: currentChainId,
    isConnecting,
    isReconnecting,
  } = useConnection();
  const { openConnectModal } = useWalletConnectModal();
  const switchChain = useSwitchChain();
  const isWalletLoading = isConnecting || isReconnecting;

  if (!address || isWalletLoading) {
    return (
      <Button
        data-submit-button
        className="h-12 w-full rounded-[14px] text-base motion-reduce:[&_svg]:animate-none"
        isLoading={isWalletLoading}
        aria-busy={isWalletLoading}
        onClick={() => openConnectModal?.()}
      >
        {isWalletLoading ? t("Connecting…") : t("Connect Wallet")}
      </Button>
    );
  }

  const targetChainId = chainId && supportedChains.some(chain => chain.id === chainId) ? chainId
    : currentChainId && supportedChains.some(chain => chain.id === currentChainId) ? currentChainId
    : supportedChains.find(chain => chain.id === DEFAULT_CHAIN_ID)?.id ?? supportedChains[0]?.id;
  if (!targetChainId) {
    return <Button data-submit-button className="h-12 w-full rounded-[14px] text-base" disabled>
      {networkUnavailableMessage}
    </Button>;
  }
  if (currentChainId && currentChainId !== targetChainId) {
    return (
      <Button
        data-submit-button
        className="h-12 w-full rounded-[14px] text-base"
        disabled={switchChain.isPending}
        isLoading={switchChain.isPending}
        onClick={() => {
          switchChain.mutate({ chainId: targetChainId }, { onError: () => toast.error("Network switch cancelled or unavailable. Select the network in your wallet.") });
        }}
      >
        Switch to {getNetworkLabel(targetChainId)}
      </Button>
    );
  }

  return (
    <Button
      data-submit-button
      className="h-12 w-full rounded-[14px] text-base"
      onClick={onClick}
      isLoading={isLoading}
      aria-busy={isLoading}
      disabled={disabled || isLoading}
    >
      {text}
    </Button>
  );
};
