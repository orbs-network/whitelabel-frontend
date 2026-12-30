import type { PartnerConfig } from "./types";
import { orbsColors } from "@/lib/partners/orbs-colors";
import { createTheme } from "./themeFromSeeds";

function tradingTheme(mode: keyof typeof orbsColors) {
  const { background, foreground, card, border, mutedForeground } = orbsColors[mode];
  return createTheme({ background, accent: foreground }, {
    surface: card, edge: border, content: foreground, "content-muted": mutedForeground,
    "content-inverse": background, "modal-bg": card,
  });
}

export const tradingThemes = { light: tradingTheme("light"), dark: tradingTheme("dark") };

export const defaultPartner: Omit<PartnerConfig, 'id'> = {
  name: process.env.VITE_TRADING_NAME || 'Orbs',
  logoUrl: process.env.VITE_TRADING_LOGO ?? '/orbs-logo.svg',
  chains: [],
  docsUrl: 'https://docs.orbs.network/v3/protocols/perpetual-hub',
  supportUrl: 'https://www.orbs.com/contact/',
  policyUrls: {
    termsOfUse: '/terms-of-use-v1.5.pdf',
    privacyPolicy: '',
  },
  theme: tradingThemes.light,
};

/** Create the appearance for the backend partner identity. */
export function createPartnerConfig(id: string): PartnerConfig {
  return { ...defaultPartner, id };
}
