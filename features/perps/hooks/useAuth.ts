import { failureReason } from "@/features/perps/lib/failureReason";
import { useCallback, useRef, useState } from "react";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { useAccount, useConfig } from "wagmi";
import { getAccount } from "wagmi/actions";
import { resolveCurrentPartnerChainKey } from "../config/constants";
import { useAuthStore } from "../stores/authStore";
import { useAuthSession } from "./useAuthSession";
import { signLogin } from "../utils/signing";
import { login as apiLogin } from "../api/auth";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { publicEnvironment } from "@/features/perps/config/partners";
import { verifyAffiliateReferral } from "./useAffiliateGate";
import { useWalletConnectModal } from "@/features/wallet-connection/provider";
import { toast } from "sonner";
import { useAppQueryParams } from "./useAppQueryParams";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import {
  DEFAULT_STAY_CONNECTED,
  getSessionExpiresAt,
  getSessionPersistence,
} from "@/features/perps/lib/authSession";
import { useSupportedChainId } from "./useSupportedChainId";
import { useShouldSwitchToSupportedChain } from "./useSwitchToSupportedChain";
import { useCurrentPartnerChainIdentity } from "./useCurrentPartnerChain";
import {
  disconnectAllWallets,
  getWalletConnectionVersion,
  isWalletDisconnectPending,
  reloadWithoutWalletSession,
} from "@/features/perps/lib/walletDisconnect";

export function useAuth() {
  const { t } = useTranslation();
  const config = useConfig();
  const queryClient = useQueryClient();
  const {
    address,
    isConnected,
    isConnecting,
  } = useAccount();
  const chainId = useSupportedChainId();
  const partnerChain = useCurrentPartnerChainIdentity();
  const shouldSwitchChain = useShouldSwitchToSupportedChain();
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const disconnectingRef = useRef(false);
  const { openConnectModal } = useWalletConnectModal();

  const { setAuth, clearAuth, clearWalletSessions } = useAuthStore();
  const { sessionKey, sessionPublicKey, sessionExpiresAt, isAuthenticated } =
    useAuthSession();
  const { sharedSession, viewerAddress, setQuery } = useAppQueryParams();
  const hasSharedSession =
    !!sharedSession || (!address && !!viewerAddress && !!sessionKey);

  const connect = useCallback(() => {
    if (disconnectingRef.current || isWalletDisconnectPending(config)) return;
    openConnectModal?.();
  }, [config, openConnectModal]);

  const { mutateAsync: loginMutation, isPending: isLoggingIn } = useMutation({
    mutationFn: async ({
      stayConnected = DEFAULT_STAY_CONNECTED,
      onSuccess,
    }: { stayConnected?: boolean, onSuccess?: () => void } = {}) => {
      if (disconnectingRef.current || isWalletDisconnectPending(config)) return;
      const connectionVersion = getWalletConnectionVersion();
      if (!address || !isConnected) {
        connect();
        return;
      }
      if (shouldSwitchChain) {
        throw new Error(t("Switch to supported chain first"));
      }
      if (!chainId) {
        throw new Error(t("Wallet chain is still loading"));
      }

      const isCurrentLogin = () => {
        const wallet = getAccount(config);
        return connectionVersion === getWalletConnectionVersion() && wallet.isConnected &&
          wallet.address === address && wallet.chainId === chainId &&
          resolveCurrentPartnerChainKey() === partnerChain.partnerChainKey;
      };
      await verifyAffiliateReferral(queryClient, address, publicEnvironment.affiliateId, "login");
      if (!isCurrentLogin()) return;

      const nextSessionKey = generatePrivateKey();
      const sessionAccount = privateKeyToAccount(nextSessionKey);
      const timestamp = BigInt(Date.now());
      const sessionExpiresAtForMode = getSessionExpiresAt(
        Number(timestamp),
        stayConnected,
      );
      const sessionExpiresAt = BigInt(sessionExpiresAtForMode);
      const sessionPersistence = getSessionPersistence(stayConnected);


      const toastId = toast.loading(t("Confirm in Wallet"), {
        description: t("Confirm the request in your wallet. You can close the connection dialog."),
        duration: Infinity,
      });
      try {
        const signature = await signLogin({
          config,
          chainId,
          user: address,
          sessionPublicKey: sessionAccount.publicKey,
          sessionExpiresAt,
          timestamp,
        });
        if (!isCurrentLogin()) return;

        toast.loading(t("Establishing connection..."), {
          id: toastId,
          description: t("Wallet confirmed. Completing your trading connection."),
          duration: Infinity,
        });
        // Register session key with backend/TEE so it can verify future signatures
        await apiLogin({
          address,
          partnerId: partnerChain.partnerId,
          chainId: String(partnerChain.chainId),
          partnerChainKey: partnerChain.partnerChainKey,
          sessionPublicKey: sessionAccount.publicKey,
          sessionExpiresAt: sessionExpiresAtForMode,
          timestamp: Number(timestamp),
          signature,
        });
        if (!isCurrentLogin()) return;

        // stayConnected persists in localStorage for 7 days. Otherwise, use sessionStorage for 24 hours.
        setAuth({
          address,
          partnerChainKey: partnerChain.partnerChainKey,
          sessionKey: nextSessionKey,
          sessionPublicKey: sessionAccount.publicKey,
          sessionExpiresAt: sessionExpiresAtForMode,
          loginSignature: signature,
          loginTimestamp: Number(timestamp),
          persistence: sessionPersistence,
        });
        setQuery({ walletReset: undefined }, "replaceIn");

      } finally {
        toast.dismiss(toastId);
      }
      toast.success(t("Established connection"));
      onSuccess?.();
    },
    onError: (error) => {
      const sessionCooldown = error.message.match(
        /RATE_LIMITED: session registration is limited to one successful update per wallet every 1m0s; retry after (\d+)ms/,
      );
      if (sessionCooldown) {
        const retryAfterMs = Number(sessionCooldown[1]);
        if (Number.isSafeInteger(retryAfterMs)) {
          toast.error(t("Please wait before enabling trading again"), {
            closeButton: true,
            description: t(
              "This wallet can only update trading access once per minute. Please wait {{count}} seconds, then try again.",
              { count: Math.max(1, Math.ceil(retryAfterMs / 1000)) },
            ),
            duration: 10000,
          });
          return;
        }
      }
      if (error.message !== "Affiliate referral code is pending") {
        toast.error(t("Login failed"), { description: failureReason(error) });
      }
    },
  });

  const logout = useCallback(async () => {
    if (disconnectingRef.current) return;
    disconnectingRef.current = true;
    setIsDisconnecting(true);
    try {
      // Invalidate pending login completions before clearing trading access.
      const completion = disconnectAllWallets(config);
      let cleanupFailed = false;
      try {
        if (address) clearWalletSessions(address);
        clearAuth(undefined, partnerChain.partnerChainKey);
      } catch {
        // Zustand updates memory before persistence; a storage exception must
        // not interrupt the wallet disconnect or its reload recovery.
        cleanupFailed = true;
      }
      setQuery({ s: undefined, v: undefined }, "replaceIn");
      if (!(await completion) || cleanupFailed) {
        reloadWithoutWalletSession();
        return;
      }
      disconnectingRef.current = false;
      setIsDisconnecting(false);
    } catch (error) {
      disconnectingRef.current = false;
      setIsDisconnecting(false);
      toast.error(t("Unable to disconnect wallet. Please try again."), { description: failureReason(error) });
    }
  }, [address, clearWalletSessions, clearAuth, config, partnerChain.partnerChainKey, setQuery, t]);

  return {
    isConnected: isConnected || hasSharedSession,
    isConnecting,
    isDisconnecting,
    isAuthenticated: isAuthenticated || hasSharedSession,
    sessionKey,
    sessionPublicKey,
    sessionExpiresAt,
    login: loginMutation,
    logout,
    isLoggingIn,
    connect,
    hasSharedSession,
  };
}
