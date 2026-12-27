"use client";

import dynamic from "next/dynamic";
import { lazy, useLayoutEffect, type ReactNode } from "react";
import { PartnerBootstrap } from "./PartnerBootstrap";
import { useTheme } from "@/lib/theme";
import { tradingThemes } from "./config/partners/default";
import { createTheme } from "./config/partners/themeFromSeeds";
import type { PartnerStyles } from "@/lib/partners/types";
import { getThemeStyles } from "@/lib/partners/themes";
import { applyThemeColors } from "./config/partners";
import { resolveThemePreview } from "./config/partners/themePreview";
import "./i18n";

const PerpsShell = lazy(() => import("./PerpsShell"));

function PerpsRuntime({ children, styles }: { children: ReactNode; styles: PartnerStyles }) {
  const { theme: mode } = useTheme();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previousLayout = root.dataset.layout;
    const scheme = root.style.colorScheme;
    root.dataset.layout = "perps";
    const colors = getThemeStyles(styles, mode).colors;
    const fallback = tradingThemes[mode];
    // Perps chart and trading tokens require hex, while shared CSS can use any CSS color.
    const hex = (value: string, initial: string) => /^#[a-f0-9]{6}$/i.test(value) ? value : initial;
    const background = hex(colors.background, fallback.base);
    const accent = hex(colors.primary, fallback["accent-primary"]);
    const card = hex(colors.card, fallback.surface);
    let theme = createTheme({ background, accent }, {
      surface: card, "modal-bg": card, edge: hex(colors.border, fallback.edge),
      content: hex(colors.foreground, fallback.content),
      "content-muted": hex(colors.mutedForeground, fallback["content-muted"]),
      "content-inverse": hex(colors.primaryForeground, fallback["content-inverse"]),
    });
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
  }, [mode, styles]);

  return (
    <PartnerBootstrap>
      <PerpsShell>{children}</PerpsShell>
    </PartnerBootstrap>
  );
}

export const PerpsProvider = dynamic(() => Promise.resolve(PerpsRuntime), { ssr: false });
