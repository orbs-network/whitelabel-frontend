import { orbsPartner, tradingMetadata } from "./orbs";
import { createBrandPalette } from "./palette";
import type { PartnerConfig, PartnerStyles } from "./types";

type ThemeOverride = Partial<Omit<PartnerStyles, "colors" | "themeOverrides">> & {
  colors?: Partial<PartnerStyles["colors"]>;
};

// Theme values are rendered into a style element. Restrict them to CSS values,
// not declarations or markup, and reject unknown keys to catch configuration typos.
function readTheme(value: string | undefined, name: string): ThemeOverride {
  if (!value) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error(`${name} must be a JSON object`); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${name} must be a JSON object`);
  const input = parsed as Record<string, unknown>;
  const validStyle = new Set([...Object.keys(orbsPartner.styles), "formContainerBorder", "tabListBorder", "selectedTabShadow"]);
  const validColors = new Set(Object.keys(orbsPartner.styles.colors));
  const check = (entry: unknown, key: string) => {
    if (typeof entry !== "string" || !entry.trim() || /[;{}<>]/.test(entry)) throw new Error(`${name}: invalid CSS value for ${key}`);
  };
  for (const [key, entry] of Object.entries(input)) {
    if (key === "colors") {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error(`${name}: colors must be an object`);
      for (const [color, colorValue] of Object.entries(entry)) {
        if (!validColors.has(color)) throw new Error(`${name}: unknown color ${color}`);
        check(colorValue, color);
      }
    } else {
      if (!validStyle.has(key) || key === "themeOverrides") throw new Error(`${name}: unknown style ${key}`);
      check(entry, key);
    }
  }
  return input as ThemeOverride;
}

function publicBrandSettings(): Record<string, string | undefined> {
  return {
    APP_APPLE_ICON_URL: process.env.APP_APPLE_ICON_URL,
    VITE_BUILDER_NAME: process.env.VITE_BUILDER_NAME,
    APP_DEFAULT_THEME: process.env.APP_DEFAULT_THEME,
    APP_DESCRIPTION: process.env.APP_DESCRIPTION,
    APP_ICON_URL: process.env.APP_ICON_URL,
    APP_ID: process.env.APP_ID,
    APP_LOGO_ALT: process.env.APP_LOGO_ALT,
    APP_LOGO_URL: process.env.APP_LOGO_URL,
    APP_NAME: process.env.APP_NAME,
    APP_PRIMARY_COLOR: process.env.APP_PRIMARY_COLOR,
    APP_THEME_DARK: process.env.APP_THEME_DARK,
    APP_THEME_LIGHT: process.env.APP_THEME_LIGHT,
    APP_TITLE: process.env.APP_TITLE,
    APP_TRADING_LABEL: process.env.APP_TRADING_LABEL,
    APP_WORDMARK: process.env.APP_WORDMARK,
    VITE_ENABLE_SPOT: process.env.VITE_ENABLE_SPOT,
    VITE_ENABLE_PERPS: process.env.VITE_ENABLE_PERPS,
    VITE_APP_URL: process.env.VITE_APP_URL,
  };
}

export function getAppId(env = publicBrandSettings()): string {
  return env.APP_ID || (env.APP_NAME ? "whitelabel" : orbsPartner.id);
}

export function getAppConfig(env = publicBrandSettings()): PartnerConfig {
  const light = readTheme(env.APP_THEME_LIGHT, "APP_THEME_LIGHT");
  const dark = readTheme(env.APP_THEME_DARK, "APP_THEME_DARK");
  const defaultTheme = env.APP_DEFAULT_THEME || "light";
  if (defaultTheme !== "light" && defaultTheme !== "dark") throw new Error("APP_DEFAULT_THEME must be light or dark");
  const palette = env.APP_PRIMARY_COLOR ? createBrandPalette(env.APP_PRIMARY_COLOR) : undefined;
  function merge(mode: "light" | "dark", shared: ThemeOverride) {
    const base = orbsPartner.styles.themeOverrides?.[mode];
    const generated = palette?.[mode];
    return { ...base, ...generated, ...shared, colors: { ...base?.colors, ...generated?.colors, ...shared.colors } };
  }
  const base = orbsPartner.styles;
  const brandName = env.APP_NAME || orbsPartner.brand.name;
  const metadata = tradingMetadata(brandName, env.VITE_ENABLE_SPOT !== "false", env.VITE_ENABLE_PERPS !== "false");
  const isCustomBrand = !!env.APP_NAME || !!env.APP_ID;
  return {
    ...orbsPartner,
    id: getAppId(env),
    brand: {
      ...orbsPartner.brand,
      name: brandName,
      builderName: env.VITE_BUILDER_NAME?.trim() || undefined,
      tradingLabel: env.APP_TRADING_LABEL || (isCustomBrand ? "Trade" : "dSPOT"),
      navWordmark: env.APP_WORDMARK || (isCustomBrand ? "" : orbsPartner.brand.navWordmark),
      logoSrc: env.APP_LOGO_URL || (isCustomBrand ? undefined : orbsPartner.brand.logoSrc),
      iconSrc: env.APP_ICON_URL || (isCustomBrand ? "/brand-icon.svg" : orbsPartner.brand.iconSrc),
      appleIconSrc: env.APP_APPLE_ICON_URL || (isCustomBrand ? "/brand-icon.svg" : orbsPartner.brand.appleIconSrc),
      navLogoClassName: isCustomBrand ? undefined : orbsPartner.brand.navLogoClassName,
      logoAlt: env.APP_LOGO_ALT || brandName,
      metadata: {
        title: env.APP_TITLE || metadata.title,
        description: env.APP_DESCRIPTION || metadata.description,
        url: env.VITE_APP_URL || undefined,
      },
    },
    styles: {
      ...base,
      themeOverrides: {
        light: merge("light", light),
        dark: merge("dark", dark),
      },
    },
    defaultTheme,
  };
}
