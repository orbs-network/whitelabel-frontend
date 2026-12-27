"use client";

import dynamic from "next/dynamic";
import { lazy, useLayoutEffect, type ReactNode } from "react";
import { PartnerBootstrap } from "./PartnerBootstrap";
import { useTheme } from "@/lib/theme";
import { tradingThemes } from "./config/partners/default";
import { applyThemeColors } from "./config/partners";
import { resolveThemePreview } from "./config/partners/themePreview";
import "./i18n";

const PerpsShell = lazy(() => import("./PerpsShell"));

function PerpsRuntime({ children }: { children: ReactNode }) {
  const { theme: mode } = useTheme();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previousLayout = root.dataset.layout;
    const scheme = root.style.colorScheme;
    root.dataset.layout = "perps";
    let theme = tradingThemes[mode];
    if (process.env.NODE_ENV === "development") {
      let storage: Storage | undefined;
      try { storage = window.sessionStorage; } catch { /* storage unavailable */ }
      theme = resolveThemePreview(window.location.search, storage)?.theme ?? theme;
    }
    applyThemeColors(theme);
    return () => {
      root.dataset.layout = previousLayout ?? "reference";
      root.style.colorScheme = scheme;
    };
  }, [mode]);

  return (
    <PartnerBootstrap>
      <PerpsShell>{children}</PerpsShell>
    </PartnerBootstrap>
  );
}

export const PerpsProvider = dynamic(() => Promise.resolve(PerpsRuntime), { ssr: false });
