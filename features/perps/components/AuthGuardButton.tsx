import { getCollateralSymbol } from "@/features/perps/utils/collateralDisplay";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { disabledTradingStyle, PendingTradingButton } from "./PendingTradingButton";
import { Checkbox } from "@/components/ui/checkbox";
import { useUserAccount } from "../hooks/useUserAccount";
import { usePortfolioAddress } from "../hooks/usePortfolioAddress";
import { useAuth } from "../hooks/useAuth";
import { cn } from "@/features/perps/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useAuthSession } from "@/features/perps/hooks/useAuthSession";
import { useShouldLogin } from "@/features/perps/hooks/useIsSessionExpired";
import { DEFAULT_STAY_CONNECTED } from "@/features/perps/lib/authSession";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useAccount } from "wagmi";
import { useIsWalletChainResolving } from "@/features/perps/hooks/useSupportedChainId";
import { useShouldShowMobileQrRescanPrompt } from "@/features/perps/hooks/useShouldShowMobileQrRescanPrompt";
import { useSwitchToSupportedChain } from "@/features/perps/hooks/useSwitchToSupportedChain";
import { useTargetChain } from "@/features/perps/hooks/useTargetChain";
import { DepositForm } from "./deposit/DepositForm";
import { hasAcceptedTermsInState, useFirstInteractionStore } from "@/features/perps/stores/firstInteractionStore";
import { Skeleton } from "@/components/ui/skeleton";
import { publicEnvironment } from "@/features/perps/config/partners";
import { useTermsReferral } from "@/features/perps/hooks/useTermsReferral";
import type { Address } from "viem";
import { useAffiliateCodeStatus } from "@/features/perps/hooks/useAffiliateCodeStatus";
import { useAffiliateGateStore } from "@/features/perps/stores/affiliateGateStore";
import { useLatestRef } from "@/features/perps/hooks/useLatestRef";

import { isPartnerApprovalPending } from '@/features/perps/config/partners/availability';

const MOBILE_QR_RESCAN_TEXT = "Enable Trading On Desktop And Scan QR Again";

interface AuthGuardButtonProps {
  children?: ReactNode;
  className?: string;
  variant?: ButtonProps["variant"];
  /** Overrides only Connect and Enable Trading without recoloring other guard states. */
  connectOrEnableVariant?: ButtonProps["variant"];
  /** When true, always renders children but intercepts clicks to trigger auth if not authenticated. */
  passthrough?: boolean;
  showMobileQrRescanMessage?: boolean;
  /** Forces the enable-trading flow even when a local session already exists. */
  forceLogin?: boolean;
  canOpenPosition?: boolean;
  onAuthenticated?: () => void;
}

interface AuthActionButtonProps {
  className: string;
  variant: ButtonProps["variant"];
}

type AuthGuardState =
  | "ready"
  | "hidden-mobile-rescan"
  | "mobile-rescan"
  | "resolving-chain"
  | "switch-chain"
  | "connect"
  | "enable-trading";

function isBlockingAuthGuardState(state: AuthGuardState) {
  return state !== "ready" && state !== "hidden-mobile-rescan";
}

function useAuthGuardState(showMobileQrRescanMessage: boolean, canOpenPosition: boolean): AuthGuardState {
  const isResolvingChain = useIsWalletChainResolving();
  const { isConnected, hasSharedSession } = useAuth();
  const { isAuthenticated } = useAuthSession();
  const { address } = useAccount();
  const needsReferral = useAffiliateGateStore(s => canOpenPosition && s.requestedFor === address?.toLowerCase());
  const needsTerms = useFirstInteractionStore(s => !!address && !hasAcceptedTermsInState(s.termsAcceptances, address));
  const shouldLogin = useShouldLogin();
  const mobileQrSessionNeedsRescan = useShouldShowMobileQrRescanPrompt();
  const { shouldSwitchChain } = useSwitchToSupportedChain();

  if (mobileQrSessionNeedsRescan && !showMobileQrRescanMessage) {
    return "hidden-mobile-rescan";
  }

  if (mobileQrSessionNeedsRescan) {
    return "mobile-rescan";
  }

  if (isResolvingChain && !hasSharedSession) {
    return "resolving-chain";
  }

  if (shouldSwitchChain && !hasSharedSession) {
    return "switch-chain";
  }

  if (!isConnected) {
    return "connect";
  }

  if (!isAuthenticated || shouldLogin === true || needsReferral || needsTerms) {
    return "enable-trading";
  }

  return "ready";
}

function MobileQrRescanButton({ className }: { className: string }) {
  const { t } = useTranslation();

  return (
    <Button
      type="button"
      disabled
      variant="secondary"
      className={cn(
        "mt-5 inline-flex min-h-[33px] items-center justify-center rounded-lg border border-edge bg-hover px-3 py-2 text-center text-[12px] font-medium leading-tight text-content-muted disabled:cursor-not-allowed disabled:opacity-100",
        className,
        "h-auto whitespace-normal",
        className.includes("h-full") && "max-w-60",
      )}
    >
      {t(MOBILE_QR_RESCAN_TEXT)}
    </Button>
  );
}

function ConnectingButton({ className, variant }: AuthActionButtonProps) {
  const { t } = useTranslation();

  return (
    <Button
      type="button"
      variant={variant}
      isLoading
      className={cn("py-2", className)}
    >
      {t("Connecting...")}
    </Button>
  );
}

function SwitchChainButton({ className, variant }: AuthActionButtonProps) {
  const { t } = useTranslation();
  const { isSwitching, switchChainName, switchToSupportedChain } =
    useSwitchToSupportedChain();

  return (
    <Button
      type="button"
      variant={variant}
      onClick={() => {
        void switchToSupportedChain();
      }}
      isLoading={isSwitching}
      className={cn("py-2", className)}
    >
      {t("Switch to")} {switchChainName}
    </Button>
  );
}

function ConnectButton({ className, variant }: AuthActionButtonProps) {
  const { t } = useTranslation();
  const { connect, isConnecting } = useAuth();

  return (
    <Button
      type="button"
      variant={variant}
      onClick={connect}
      isLoading={isConnecting}
      className={cn("py-2", className)}
    >
      {t("Connect")}
    </Button>
  );
}

function EnableTradingButton({
  className,
  onOpen,
  variant,
  disabled = false,
}: AuthActionButtonProps & {
  onOpen: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { isLoggingIn } = useAuth();

  return (
    <Button
      type="button"
      variant={variant}
      onClick={onOpen}
      disabled={disabled}
      isLoading={isLoggingIn}
      className={cn("py-2", className, disabled && disabledTradingStyle)}
    >
      {isLoggingIn ? t("Confirm in Wallet") : t("Enable Trading")}
    </Button>
  );
}

/** The deposit prompt shown after a user first enables trading. */
type DepositTarget = { address: Address; chainId: number };

function FirstEnableDepositDialog({ target, onOpenChange }: {
  target: DepositTarget;
  onOpenChange: (open: boolean) => void;
}) {
  const wallet = useAccount();
  const portfolio = usePortfolioAddress();
  const { isAuthenticated } = useAuthSession(target.address);
  const account = useUserAccount({ freshOnMount: true });
  const current = wallet.isConnected && wallet.address === target.address && wallet.chainId === target.chainId &&
    portfolio?.toLowerCase() === target.address.toLowerCase() && isAuthenticated;
  // Never decide from a cached zero or from available margin alone.
  const empty = account.data?.hasNoBalance && !account.data.positions.length && !account.data.orders.length;
  const ready = current && account.isEnabled && !account.isError && account.isFetchedAfterMount;
  useEffect(() => {
    if (ready && empty) {
      useFirstInteractionStore.getState().markFirstEnableDepositPromptShown(target.address);
    } else if (!current || account.isError || (!account.isLoading && !account.isEnabled) || ready) {
      onOpenChange(false);
    }
  }, [account.isEnabled, account.isError, account.isLoading, current, empty, onOpenChange, ready, target.address]);

  if (!ready || !empty) return null;
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <FirstEnableDepositContent onDepositSuccess={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FirstEnableDepositContent({
  onDepositSuccess,
}: {
  onDepositSuccess: () => void;
}) {
  const { t } = useTranslation();
  const targetChain = useTargetChain();

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-center">
          {t("Deposit {{collateralSymbol}} from", { collateralSymbol: getCollateralSymbol() })} {targetChain?.name}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {t("Deposit {{collateralSymbol}} into the trading platform", { collateralSymbol: getCollateralSymbol() })}
        </DialogDescription>
      </DialogHeader>

      <DepositForm onDepositSuccess={onDepositSuccess} />
    </>
  );
}

function EstablishConnectionContent({
  onStayConnectedChange,
  onSubmit,
  stayConnected,
  isLoggingIn,
}: {
  onStayConnectedChange: (value: boolean) => void;
  onSubmit: () => void;
  stayConnected: boolean;
  isLoggingIn: boolean;
}) {
  const { t } = useTranslation();

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-center">
          {t("Establish Connection")}
        </DialogTitle>
        <DialogDescription className="text-center text-sm text-content-muted">
          {t(
            "This signature is gas-free to send. It opens a decentralized channel for gas-free and instantaneous trading.",
          )}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <label className="flex items-center justify-center gap-2 cursor-pointer">
          <Checkbox
            checked={stayConnected}
            onCheckedChange={(value) => onStayConnectedChange(value === true)}
          />
          <span className="text-sm text-content-muted">
            {t("Stay Connected For 7 Days")}
          </span>
        </label>

        <Button
          variant="default"
          className="w-full"
          isLoading={isLoggingIn}
          onClick={onSubmit}
        >
          {isLoggingIn ? t("Confirm in Wallet") : t("Establish Connection")}
        </Button>
      </div>
    </>
  );
}

function EnableTradingCheck({ address, open, onUnlinked, children }: {
  open: boolean;
  address: Address;
  onUnlinked: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const referral = useTermsReferral(address, open);
  useEffect(() => {
    if (open && referral.status === "unlinked") onUnlinked();
  }, [open, referral.status, onUnlinked]);

  if (referral.status === "linked" || referral.status === "owner") return children;
  const failed = referral.status === "error";
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-center">{t("Enable Trading")}</DialogTitle>
        <DialogDescription className={failed ? "text-center" : "sr-only"}>
          {failed ? t("Unable to verify your wallet’s link status. Please retry.") : t("Loading...")}
        </DialogDescription>
      </DialogHeader>
      {failed ? <Button onClick={referral.retry}>{t("Retry")}</Button> : (
        <div aria-busy="true" className="flex flex-col items-center gap-4">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-9 w-full" />
        </div>
      )}
    </>
  );
}

function AuthModal({
  onUnlinked,
  modalOpen,
  onEstablishConnection,
  onOpenChange,
  onStayConnectedChange,
  depositTarget,
  stayConnected,
  isLoggingIn,
}: {
  onUnlinked: () => void;
  modalOpen: boolean;
  onEstablishConnection: () => void;
  onOpenChange: (open: boolean) => void;
  onStayConnectedChange: (value: boolean) => void;
  depositTarget: DepositTarget | null;
  stayConnected: boolean;
  isLoggingIn: boolean;
}) {
  const { address } = useAccount();
  if (depositTarget) return modalOpen ? <FirstEnableDepositDialog target={depositTarget} onOpenChange={onOpenChange} /> : null;
  const connection = (
    <EstablishConnectionContent
      onStayConnectedChange={onStayConnectedChange}
      onSubmit={onEstablishConnection}
      stayConnected={stayConnected}
      isLoggingIn={isLoggingIn}
    />
  );
  return (
    <Dialog open={modalOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        {address && publicEnvironment.affiliateId ? (
          <EnableTradingCheck open={modalOpen} address={address} onUnlinked={onUnlinked}>{connection}</EnableTradingCheck>
        ) : connection}
      </DialogContent>
    </Dialog>
  );
}

function useEnableTradingModal(registrationSatisfied: boolean, onAuthenticated?: () => void) {
  const { address, isConnected, chainId } = useAccount();
  const currentWallet = useLatestRef({ address, isConnected });
  const activeRef = useRef(true);
  const { login, isLoggingIn } = useAuth();
  const { isAuthenticated } = useAuthSession();
  useEffect(() => {
    activeRef.current = true;
    return () => { activeRef.current = false; };
  }, []);
  const [modalOpen, setModalOpen] = useState(false);
  const [depositTarget, setDepositTarget] = useState<DepositTarget | null>(null);
  const [stayConnected, setStayConnected] = useState(DEFAULT_STAY_CONNECTED);

  const handleModalOpenChange = useCallback((open: boolean) => {
    setModalOpen(open);
    if (!open) setDepositTarget(null);
  }, []);

  const handleEnableTradingSuccess = useCallback(() => {
    onAuthenticated?.();
    if (address && chainId && useFirstInteractionStore.getState().shouldShowFirstEnableDepositPrompt(address)) {
      setDepositTarget({ address, chainId });
    } else {
      setModalOpen(false);
    }
  }, [address, chainId, onAuthenticated]);

  const requestTerms = useCallback(() => {
    if (!registrationSatisfied || !address || !isConnected) return;
    setModalOpen(false);
    useAffiliateGateStore.getState().request(address, () => {
      if (!isAuthenticated && activeRef.current && currentWallet.current.isConnected && currentWallet.current.address === address &&
          useFirstInteractionStore.getState().hasAcceptedTerms(address)) {
        setModalOpen(true);
      }
    });
  }, [address, currentWallet, isAuthenticated, isConnected, registrationSatisfied]);

  const ensureTermsAccepted = useCallback(() => {
    if (!registrationSatisfied || !address || !isConnected) return false;
    if (useFirstInteractionStore.getState().hasAcceptedTerms(address)) return true;
    requestTerms();
    return false;
  }, [address, isConnected, registrationSatisfied, requestTerms]);

  const openEnableTradingModal = useCallback(() => {
    setDepositTarget(null);
    if (useAffiliateGateStore.getState().requestedFor === address?.toLowerCase()) {
      requestTerms();
      return;
    }
    if (ensureTermsAccepted()) setModalOpen(true);
  }, [address, ensureTermsAccepted, requestTerms]);

  const establishConnection = useCallback(() => {
    if (!ensureTermsAccepted()) return;
    login({
      stayConnected,
      onSuccess: handleEnableTradingSuccess,
    });
  }, [ensureTermsAccepted, handleEnableTradingSuccess, login, stayConnected]);

  return {
    establishConnection,
    handleModalOpenChange,
    isLoggingIn,
    modalOpen,
    openEnableTradingModal,
    onUnlinked: requestTerms,
    setStayConnected,
    depositTarget,
    stayConnected,
  };
}

function useAuthPassthroughClick(guardState: AuthGuardState) {
  const { connect } = useAuth();
  const { switchToSupportedChain } = useSwitchToSupportedChain();

  return useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      switch (guardState) {
        case "switch-chain":
          void switchToSupportedChain();
          break;
        case "connect":
          connect();
          break;
        default:
          break;
      }
    },
    [connect, guardState, switchToSupportedChain],
  );
}

function AuthPassthrough({
  authModal,
  children,
  onClick,
}: {
  authModal: ReactNode;
  children: ReactNode;
  onClick: (event: MouseEvent<HTMLDivElement>) => void;
}) {
  const { t } = useTranslation();
  const mobileQrSessionNeedsRescan = useShouldShowMobileQrRescanPrompt();

  return (
    <>
      <div
        onClick={onClick}
        className={
          mobileQrSessionNeedsRescan ? "cursor-not-allowed" : "cursor-pointer"
        }
        title={
          mobileQrSessionNeedsRescan ? t(MOBILE_QR_RESCAN_TEXT) : undefined
        }
      >
        {children}
      </div>
      {authModal}
    </>
  );
}

function AuthGuardAction({
  className,
  connectOrEnableVariant,
  guardState,
  onEnableTradingOpen,
  variant,
}: AuthActionButtonProps & {
  connectOrEnableVariant?: ButtonProps["variant"];
  guardState: AuthGuardState;
  onEnableTradingOpen: () => void;
}) {
  switch (guardState) {
    case "mobile-rescan":
      return <MobileQrRescanButton className={className} />;
    case "resolving-chain":
      return <ConnectingButton className={className} variant={variant} />;
    case "switch-chain":
      return <SwitchChainButton className={className} variant={variant} />;
    case "connect":
      return (
        <ConnectButton
          className={className}
          variant={connectOrEnableVariant ?? variant}
        />
      );
    case "enable-trading":
      return (
        <EnableTradingButton
          className={className}
          onOpen={onEnableTradingOpen}
          variant={connectOrEnableVariant ?? variant}
        />
      );
    case "hidden-mobile-rescan":
    case "ready":
      return null;
  }
}

/**
 * Guards on wallet connection and authentication.
 * - QR-linked mobile session missing → rescan instruction
 * - Not connected → "Connect" button
 * - Not authenticated → "Enable Trading" button + modal
 * - Authenticated → renders children
 */
export function AuthGuardButton({
  children,
  className = "w-full",
  variant = "default",
  connectOrEnableVariant,
  passthrough = false,
  showMobileQrRescanMessage = true,
  forceLogin = false,
  canOpenPosition = false,
  onAuthenticated,
}: AuthGuardButtonProps) {
  const { registrationSatisfied, status: dexStatus, reportedCreator } = useAffiliateCodeStatus();
  const resolvedGuardState = useAuthGuardState(showMobileQrRescanMessage, canOpenPosition);
  const guardState = forceLogin ? "enable-trading" : resolvedGuardState;
  const needsAuth = isBlockingAuthGuardState(guardState);
  const enableTradingModal = useEnableTradingModal(registrationSatisfied, onAuthenticated);
  const handlePassthroughClick = useAuthPassthroughClick(guardState);
  const authModal = (
    <AuthModal
      onUnlinked={enableTradingModal.onUnlinked}
      modalOpen={enableTradingModal.modalOpen}
      onEstablishConnection={enableTradingModal.establishConnection}
      onOpenChange={enableTradingModal.handleModalOpenChange}
      onStayConnectedChange={enableTradingModal.setStayConnected}
      depositTarget={enableTradingModal.depositTarget}
      stayConnected={enableTradingModal.stayConnected}
      isLoggingIn={enableTradingModal.isLoggingIn}
    />
  );

  if (isPartnerApprovalPending()) {
    return null;
  }

  if (guardState === "enable-trading" && !registrationSatisfied) {
    if (dexStatus === "pending") {
      return <PendingTradingButton reportedCreator={reportedCreator} className={className} variant={connectOrEnableVariant ?? variant} />;
    }
    return <EnableTradingButton className={className} variant={connectOrEnableVariant ?? variant}
      disabled onOpen={enableTradingModal.openEnableTradingModal} />;
  }

  if (passthrough && needsAuth && guardState !== "enable-trading") {
    return (
      <AuthPassthrough authModal={authModal} onClick={handlePassthroughClick}>
        {children}
      </AuthPassthrough>
    );
  }

  return (
    <>
      {needsAuth ? (
        <AuthGuardAction
          className={className}
          connectOrEnableVariant={connectOrEnableVariant}
          guardState={guardState}
          onEnableTradingOpen={enableTradingModal.openEnableTradingModal}
          variant={variant}
        />
      ) : (
        children
      )}
      {authModal}
    </>
  );
}
