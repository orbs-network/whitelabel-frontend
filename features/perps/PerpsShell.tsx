import { HeaderActions } from "./components/header/HeaderActions";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "./hooks/useRoute";
import { useConfig } from "wagmi";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { TradingLoading } from "@/components/trading-loading";
import { useOriginActivation } from "./hooks/useOriginActivation";
import { ToastContainer } from "./components/ToastContainer";
import { toast } from "sonner";
import { useTranslation } from "./hooks/useSafeTranslation";
import { consumeWalletResetNotice, watchWalletAccountChanges } from "./lib/walletDisconnect";
import { useAuth } from "./hooks/useAuth";
import { AuthGuard } from "./components/AuthGuard";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { TermsAcceptanceModal } from "./components/TermsAcceptanceModal";
import { ServerUnavailableBanner } from "./components/ServerUnavailableBanner";

import { isPartnerApprovalPending } from './config/partners/availability';
import { partner } from "./config/partners";
import { usePreventIosSwipeNavigation } from "./hooks/usePreventIosSwipeNavigation";
import { usePreventMobileInputFocusZoom } from "./hooks/usePreventMobileInputFocusZoom";
import {
  getCanonicalAppChainSearch,
  getPartnerChainIds,
} from "./utils/config";
import { useCurrentPartnerChainKey } from "./hooks/useCurrentPartnerChain";


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    },
  },
});

function AppChainQueryParamNormalizer() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const canonical = getCanonicalAppChainSearch({
      chainIds: getPartnerChainIds(partner.chains),
      search: location.search,
    });
    if (canonical.isCanonical) {
      return;
    }

    navigate(
      `${location.pathname}${canonical.search}${location.hash}`,
      { replace: true },
    );
  }, [location.hash, location.pathname, location.search, navigate]);

  return null;
}

function RuntimeSelectionCacheReset() {
  const queryClient = useQueryClient();
  const partnerChainKey = useCurrentPartnerChainKey();
  const previousKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const nextKey = partnerChainKey;
    if (previousKeyRef.current === null) {
      previousKeyRef.current = nextKey;
      return;
    }
    if (previousKeyRef.current === nextKey) {
      return;
    }

    previousKeyRef.current = nextKey;
    void queryClient.resetQueries();
  }, [partnerChainKey, queryClient]);

  return null;
}

function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  return (
    <ErrorBoundary resetKey={`${location.pathname}${location.search}`}>
      {children}
    </ErrorBoundary>
  );
}

const Listeners = () => {
  usePreventIosSwipeNavigation();
  usePreventMobileInputFocusZoom();

  return null;
};

function WalletConnectionRecovery() {
  const config = useConfig();
  const { logout } = useAuth();
  useEffect(() => watchWalletAccountChanges(config, logout), [config, logout]);
  return null;
}

function PerpsAvailability() {
  const originPending = useOriginActivation();
  return (
    <>
      <ServerUnavailableBanner originPending={originPending} />
      <ToastContainer originPending={originPending} />
    </>
  );
}

export default function PerpsShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!isPartnerApprovalPending() && consumeWalletResetNotice()) {
      toast.info(t("Wallet connection reset. Select your account in your wallet, then connect again."));
    }
  }, [t]);
  return (
    <QueryClientProvider client={queryClient}>
      <AppChainQueryParamNormalizer />
      <RuntimeSelectionCacheReset />
      {!isPartnerApprovalPending() && <>
        <WalletConnectionRecovery />
        <TermsAcceptanceModal />
        <AuthGuard />
      </>}
      <Listeners />
      <HeaderActions />
      <PerpsAvailability />
      <RouteErrorBoundary>
        <Suspense fallback={<TradingLoading />}>
          {children}
        </Suspense>
      </RouteErrorBoundary>
    </QueryClientProvider>
  );
}
