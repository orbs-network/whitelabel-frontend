"use client";
import { shouldReconnectWallet, watchExplicitWalletConnections } from "@/features/perps/lib/walletDisconnect";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { normalizeLanguage } from "@/features/perps/i18n";
import { darkTheme, lightTheme, RainbowKitProvider } from "@rainbow-me/rainbowkit";
import { useSelectedLayoutSegment } from "next/navigation";
import { useTheme } from "./theme";
import dynamic from "next/dynamic";
import { WagmiProvider } from "wagmi";
import type { PartnerBrand, PartnerStyles } from "./partners/types";
import { getThemeStyles } from "./partners/themes";
import { QueryProvider } from "./query-provider";
import { useWagmiConfig } from "./wagmi-config";
import { WalletReturnReconnect } from "@/features/wallet-connection/return-reconnect";
import { WalletConnectionProvider } from "@/features/wallet-connection/provider";
import { AppLoading } from "@/components/app-loading";
import { PendingSwapMonitor } from "@/features/swap/activity";
import { OrderFillMonitor } from "@/features/order-history/order-fill-monitor";
import { useIsMobile } from "./hooks/use-is-mobile";

const AppProvider = dynamic(
  () => import("./context").then((mod) => mod.AppProvider),
  { ssr: false, loading: Fallback },
);

const createQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});

function Fallback() {
  return <AppLoading />;
}

export function Providers({ children, partnerBrand, spotStyles, perpsStyles }: {
  children: React.ReactNode;
  partnerBrand: PartnerBrand;
  spotStyles: PartnerStyles;
  perpsStyles: PartnerStyles;
}) {
  const { i18n } = useTranslation();
  const config = useWagmiConfig({ partnerBrand });
  const [reconnect] = useState(() => typeof window === "undefined" || shouldReconnectWallet());
  useEffect(() => watchExplicitWalletConnections(config), [config]);
  const [queryClient] = useState(createQueryClient);
  const { theme } = useTheme();
  const isMobile = useIsMobile("(max-width: 767px)");
  const partnerStyles = useSelectedLayoutSegment() === "(perps)" ? perpsStyles : spotStyles;
  const walletTheme = useMemo(() => {
    const colors = getThemeStyles(partnerStyles, theme).colors;
    return (theme === "dark" ? darkTheme : lightTheme)({ accentColor: colors.primary, accentColorForeground: colors.primaryForeground });
  }, [partnerStyles, theme]);
  useEffect(() => {
    const background = getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", background);
  }, [theme, partnerStyles]);
  return (
    <WagmiProvider config={config} reconnectOnMount={reconnect}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider locale={normalizeLanguage(i18n.language)} theme={walletTheme} modalSize={isMobile ? "compact" : "wide"}>
          <WalletConnectionProvider>
            <Suspense fallback={<Fallback />}>
              <QueryProvider>
                <WalletReturnReconnect />
                {children}
              </QueryProvider>
            </Suspense>
          </WalletConnectionProvider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export function SpotProviders({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PendingSwapMonitor />
      <OrderFillMonitor />
      <AppProvider>{children}</AppProvider>
    </>
  );
}
