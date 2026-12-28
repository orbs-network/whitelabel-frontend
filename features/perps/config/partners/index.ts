import { perpsEnabled } from '@/lib/products';
import type { PartnerConfig, ThemeColors } from './types';
import { createPartnerConfig } from './default';
import { resolvePublicEnvironment } from './environment';
import { PARTNER_ID } from './identity';

export type {
  PartnerConfig,
  PartnerChainConfig,
  PartnerFeatureFlags,
  PartnerMarketPreferences,
  ThemeColors,
} from './types';

export const publicEnvironment = resolvePublicEnvironment({
  VITE_PERPS_DEX_ID: perpsEnabled ? process.env.VITE_PERPS_DEX_ID : undefined,
  VITE_BUILDER_NAME: process.env.VITE_BUILDER_NAME,
  VITE_WALLETCONNECT_PROJECT_ID: process.env.VITE_WALLETCONNECT_PROJECT_ID,
});

export const partner: PartnerConfig = createPartnerConfig(PARTNER_ID);

let appliedThemeColors: ThemeColors = partner.theme;
const appliedThemeColorListeners = new Set<() => void>();

/** Read the theme currently applied to the document, including explicit color updates. */
export function getAppliedThemeColors(): ThemeColors {
  return appliedThemeColors;
}

/** Subscribe to runtime theme changes without coupling consumers to a page. */
export function subscribeAppliedThemeColors(listener: () => void): () => void {
  appliedThemeColorListeners.add(listener);
  return () => appliedThemeColorListeners.delete(listener);
}

/** Convert a hex color like '#0e0e10' to '14 14 16' (space-separated RGB) */
function hexToRgb(hex: string): string {
  if (hex.startsWith('rgba(') || hex.startsWith('rgb(')) {
    const match = hex.match(/[\d.]+/g);
    if (match && match.length >= 3) return `${match[0]} ${match[1]} ${match[2]}`;
  }
  const h = hex.replace('#', '');
  const num = parseInt(h, 16);
  return `${(num >> 16) & 255} ${(num >> 8) & 255} ${num & 255}`;
}

/** Match native and embedded controls to the surface's relative luminance. */
export function getThemeColorScheme(theme: ThemeColors): 'light' | 'dark' {
  const [r, g, b] = hexToRgb(theme.surface).split(' ').map((channel) => {
    const value = Number(channel) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? 'light' : 'dark';
}

/** Keys that are raw CSS values (not RGB-converted) */
const RAW_KEYS = new Set([
  'button-primary-bg',
  'button-primary-bg-hover',
  'button-primary-border',
  'button-primary-disabled-bg',
  'button-primary-disabled-border',
  'trade-long-active-bg',
  'trade-long-active-border',
  'trade-short-active-bg',
  'trade-short-active-border',
  'trade-side-inactive-bg',
  'trade-side-inactive-border',
  'shadow-card',
  'shadow-modal',
  'shadow-glow',
  'overlay',
]);

export function getPartnerDocumentTitle(p: PartnerConfig = partner): string {
  return `${p.name} | Perpetual Trading`;
}

/** Build the CSS custom properties consumed by themed component scopes. */
export function getThemeColorVariables(theme: ThemeColors): Record<string, string> {
  return Object.fromEntries(
    Object.entries(theme).map(([key, value]) => [
      `--perps-${key}`,
      RAW_KEYS.has(key) ? value : hexToRgb(value),
    ]),
  );
}

/** Inject theme CSS variables onto :root without changing partner metadata. */
export function applyThemeColors(theme: ThemeColors): void {
  appliedThemeColors = theme;
  document.documentElement.style.colorScheme = getThemeColorScheme(theme);
  const variables = getThemeColorVariables(theme);
  for (const [property, value] of Object.entries(variables)) {
    document.documentElement.style.setProperty(property, value);
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.base);

  for (const listener of appliedThemeColorListeners) listener();
}
