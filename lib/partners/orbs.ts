import type { PartnerConfig } from "./types";

import { orbsColors } from "./orbs-colors";

function palette(colors: typeof orbsColors.light) {
  const { background, foreground, card, secondary, muted, mutedForeground, border, positive, negative } = colors;
  return {
    selectedTabBackground: foreground, selectedTabForeground: background,
    navBackground: background, formContainerBackground: card,
    formPanelBackground: secondary, formPanelBorder: border, tabListBackground: secondary,
    settingsTriggerHoverBackground: muted, settingsTriggerForeground: foreground,
    colors: {
      background, foreground, card, cardForeground: foreground, popover: card, popoverForeground: foreground,
      primary: foreground, primaryForeground: background, secondary, secondaryForeground: foreground,
      muted, mutedForeground, accent: muted, accentForeground: foreground, destructive: negative,
      border, input: border, ring: foreground,
      chart1: foreground, chart2: positive, chart3: mutedForeground, chart4: secondary, chart5: negative,
      sidebar: card, sidebarForeground: foreground, sidebarPrimary: foreground,
      sidebarPrimaryForeground: background, sidebarAccent: muted, sidebarAccentForeground: foreground,
      sidebarBorder: border, sidebarRing: foreground,
    },
  };
}

export const orbsPartner: PartnerConfig = {
  id: "orbs",
  features: { customConnectModal: false },
  brand: {
    name: "Orbs",
    navWordmark: "Orbs",
    logoSrc: "/orbs-logo.svg",
    navLogoClassName: "!size-7",
    iconSrc: "/orbs-logo.svg",
    appleIconSrc: "/icon.png",
    logoAlt: "Orbs",
    externalUrl: "https://www.orbs.com/",
    metadata: {
      title: "Swap | Orbs",
      description: "Swap tokens and place TWAP, limit, stop loss, and take profit orders on dSPOT, powered by Orbs.",
      url: "https://www.orbs.com/",
    },
  },
  styles: {
    radius: "1rem",
    fontFamily: '"Orbs Montserrat", Montserrat, ui-sans-serif, system-ui, sans-serif',
    controlRadius: "16px",
    formContainerRadius: "28px",
    formPanelRadius: "20px",
    submitButtonRadius: "16px",
    selectedTabRadius: "999px",
    tabListRadius: "999px",
    settingsTriggerBackground: "transparent",
    ...palette(orbsColors.light),
    themeOverrides: { dark: palette(orbsColors.dark) },
  },
};
