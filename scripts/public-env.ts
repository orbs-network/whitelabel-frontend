/** Resolve legacy names only at build time. Never expose the entire host environment. */
export function publicSettings(env: Record<string, string | undefined>, devServer = false) {
  const tools = env.VITE_DEVELOPER_TOOLS ?? env.NEXT_PUBLIC_DEVELOPER_TOOLS;
  const sharedId = env.VITE_DEX_ID ?? env.NEXT_DEX_ID;
  return {
    // An explicit empty value clears a legacy ID for just that product.
    VITE_SPOT_DEX_ID: env.VITE_SPOT_DEX_ID ?? sharedId ?? env.NEXT_PLATFORM ?? "",
    VITE_PERPS_DEX_ID: env.VITE_PERPS_DEX_ID ?? sharedId ?? env.NEXT_PUBLIC_DEX_ID ?? "",
    VITE_SPOT_PARTNER: env.VITE_SPOT_PARTNER ?? env.VITE_PARTNER ?? env.NEXT_PARTNER ?? "",
    VITE_ENABLE_SPOT: env.VITE_ENABLE_SPOT ?? env.NEXT_PUBLIC_ENABLE_SPOT ?? "",
    VITE_ENABLE_PERPS: env.VITE_ENABLE_PERPS ?? env.NEXT_PUBLIC_ENABLE_PERPS ?? "",
    VITE_BUILDER_NAME: env.VITE_BUILDER_NAME ?? env.APP_BUILDER_NAME ?? "",
    VITE_WALLETCONNECT_PROJECT_ID: env.VITE_WALLETCONNECT_PROJECT_ID ?? env.NEXT_PUBLIC_PROJECT_ID ?? "",
    VITE_APP_URL: env.VITE_APP_URL ?? env.NEXT_PUBLIC_APP_URL ?? "",
    VITE_ORBS_CONNECT_MODAL: env.VITE_ORBS_CONNECT_MODAL ?? env.NEXT_PUBLIC_ORBS_CONNECT_MODAL ?? "",
    VITE_DEVELOPER_TOOLS: String(tools === undefined ? devServer : tools === "true"),
    VITE_SPOT_DOCS_URL: env.VITE_SPOT_DOCS_URL ?? env.NEXT_PUBLIC_SPOT_DOCS_URL ?? "",
    VITE_RPC_URLS: env.VITE_RPC_URLS ?? "",
    VITE_RPC_GATEWAY: env.VITE_RPC_GATEWAY ?? "",
    APP_ID: env.APP_ID ?? "",
    APP_NAME: env.VITE_APP_NAME ?? env.APP_NAME ?? "",
    APP_WORDMARK: env.APP_WORDMARK ?? "",
    APP_TRADING_LABEL: env.APP_TRADING_LABEL ?? "",
    APP_LOGO_URL: env.VITE_LOGO_URL ?? env.APP_LOGO_URL ?? "",
    APP_LOGO_ALT: env.APP_LOGO_ALT ?? "",
    APP_ICON_URL: env.APP_ICON_URL ?? "",
    APP_APPLE_ICON_URL: env.APP_APPLE_ICON_URL ?? "",
    APP_TITLE: env.APP_TITLE ?? "",
    APP_DESCRIPTION: env.APP_DESCRIPTION ?? "",
    APP_DEFAULT_THEME: env.APP_DEFAULT_THEME ?? "",
    APP_PRIMARY_COLOR: env.APP_PRIMARY_COLOR ?? "",
    APP_THEME_LIGHT: env.APP_THEME_LIGHT ?? "",
    APP_THEME_DARK: env.APP_THEME_DARK ?? "",
    SPOT_BRAND_PREVIEW: env.SPOT_BRAND_PREVIEW ?? "",
  };
}
