import { publicSettings } from "./scripts/public-env";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import { getAppConfig } from "./lib/partners/config";
import { getDefaultTheme, getPartnerThemeCss, getProductStyles, getThemeStyles } from "./lib/partners/themes";
import { spotTheme } from "./lib/partners/spot-theme";
import { perpsTheme } from "./lib/partners/perps-theme";
import { getRpcGateway, getRpcUrls } from "./lib/rpc-config";
import { resolvePublicEnvironment } from "./features/perps/config/partners/environment";

import { PUBLIC_API_URL, PUBLIC_WS_URL, DEV_PROXY_API_PREFIX, DEV_PROXY_WS_PREFIX } from "./features/perps/config/apiEndpoints";

const root = fileURLToPath(new URL(".", import.meta.url));
// The RainbowKit 2 barrel imports Gemini, which Wagmi 3 removed.
// Both dependency prebundling and production must select just our wallets.
const walletBarrel = /@rainbow-me[/\\]rainbowkit[/\\]dist[/\\]wallets[/\\]walletConnectors[/\\]index\.js$/;
const walletExports = ["coinbase", "injected", "metaMask", "phantom", "rabby", "rainbow", "safe", "walletConnect"]
  .map(name => `export { ${name}Wallet } from "./${name}Wallet/${name}Wallet.js";`).join("\n");

/** Development-only proxy for the public backend defined in apiEndpoints.ts. */
function createDevProxy(): Record<string, ProxyOptions> {
  const ws = new URL(PUBLIC_WS_URL);
  const configure: NonNullable<ProxyOptions['configure']> = (server) => {
    // HTTP forwarding is server-to-server. The public WS service requires its
    // approved origin even through a local proxy; this is not an app setting.
    server.on("proxyReq", request => {
      request.removeHeader("cookie");
      request.removeHeader("origin");
    });
    server.on("proxyReqWs", request => {
      request.removeHeader("cookie");
      request.setHeader("origin", "https://perps.orbs.network");
    });
  };
  return {
    [DEV_PROXY_WS_PREFIX]: {
      target: ws.origin,
      changeOrigin: true,
      configure,
      ws: true,
      rewrite: path => `${ws.pathname || "/"}${path.slice(DEV_PROXY_WS_PREFIX.length)}`,
    },
    [DEV_PROXY_API_PREFIX + "/"]: {
      target: PUBLIC_API_URL,
      changeOrigin: true,
      configure,
      rewrite: path => path.slice(DEV_PROXY_API_PREFIX.length) || "/",
    },
  };
}

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, root, "");
  if (env.RPC_URL || env.RPC_URLS) {
    throw new Error("Private RPC_URL/RPC_URLS cannot be bundled. Remove them and use a browser-safe VITE_RPC_GATEWAY or VITE_RPC_URLS.");
  }
  const devServer = command === "serve" && !isPreview;
  const settings = publicSettings(env, devServer);
  if (settings.VITE_ENABLE_SPOT === "false" && settings.VITE_ENABLE_PERPS === "false") {
    throw new Error("Enable at least one trading product.");
  }
  if (settings.VITE_ENABLE_PERPS !== "false") resolvePublicEnvironment(settings);
  const urls = getRpcUrls(settings.VITE_RPC_URLS);
  const gateway = getRpcGateway(settings.VITE_RPC_GATEWAY);
  Object.assign(settings, {
    VITE_RPC_CHAIN_IDS: gateway ? "" : Object.keys(urls ?? {}).join(","),
    VITE_TRADING_NAME: settings.APP_NAME || "Orbs",
    VITE_TRADING_LOGO: settings.APP_LOGO_URL || (settings.APP_NAME || settings.APP_ID ? "" : "/orbs-logo.svg"),
  });
  const partner = getAppConfig(settings);
  const { brand, styles } = partner;
  const theme = partner.defaultTheme ?? getDefaultTheme(styles);
  const spotStyles = getProductStyles(styles, spotTheme);
  const perpsStyles = getProductStyles(styles, perpsTheme);
  const customTheme = spotStyles !== styles || settings.APP_PRIMARY_COLOR || settings.APP_THEME_LIGHT || settings.APP_THEME_DARK;
  const css = spotStyles === perpsStyles ? getPartnerThemeCss(styles)
    : [getPartnerThemeCss(spotStyles, "reference"), getPartnerThemeCss(perpsStyles, "perps")].join("\n");
  const tools = settings.VITE_DEVELOPER_TOOLS !== "false";
  const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  return {
    envPrefix: [],
    define: Object.fromEntries(Object.entries(settings).map(([key, value]) => ["process.env." + key, JSON.stringify(value)])),
    resolve: { alias: {
      "@": root,
      "@developer-tools": root + (tools ? "features/developer-tools/entry.tsx" : "app/no-tools.ts"),
      "@developer-inspector": root + (tools ? "features/eip712-inspector/inspector.tsx" : "app/no-tools.ts"),
    } },
    optimizeDeps: {
      esbuildOptions: {
        plugins: [{
          name: "configured-wallets",
          setup(build) {
            build.onLoad({ filter: walletBarrel }, () => ({ contents: walletExports }));
          },
        }],
      },
    },
    plugins: [react(), {
      name: "configured-wallets",
      apply: "build",
      transform(_, id) {
        if (walletBarrel.test(id)) return walletExports;
      },
    }, {
      name: "trading-metadata",
      transformIndexHtml(html) {
        const { title, description } = brand.metadata;
        const host = (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) || env.VERCEL_URL;
        const site = brand.metadata.url || (host ? `https://${host}` : "");
        const url = site ? new URL(site).origin : "";
        const customBrand = settings.APP_NAME || settings.APP_ID || settings.APP_LOGO_URL || settings.APP_ICON_URL;
        const defaultImage = !customBrand && !env.VITE_SOCIAL_IMAGE_URL;
        const imagePath = env.VITE_SOCIAL_IMAGE_URL || (defaultImage ? "/orbs-social.png" : "");
        const image = imagePath && url ? new URL(imagePath, url).href : imagePath;
        const imageAlt = defaultImage ? "Orbs — Decentralized trading" : title;
        return html.replace('<html lang="en"', () =>
          `<html lang="en" class="${theme}" data-partner="${escape(partner.id)}"${customTheme ? ' data-custom-theme="true"' : ''} data-spot-platform="${escape(settings.VITE_SPOT_DEX_ID)}" data-spot-partner="${escape(settings.VITE_SPOT_PARTNER)}"`
        ).replace("<title>Trading</title>", () => [
          '<title>' + escape(title) + '</title>',
          '<meta name="description" content="' + escape(description) + '">',
          '<meta name="application-name" content="' + escape(brand.name) + '">',
          '<meta property="og:title" content="' + escape(title) + '">',
          '<meta property="og:description" content="' + escape(description) + '">',
          '<meta property="og:site_name" content="' + escape(brand.name) + '">',
          '<meta property="og:type" content="website">',
          url ? '<meta property="og:url" content="' + escape(url) + '">' : "",
          image ? '<meta property="og:image" content="' + escape(image) + '">' : "",
          image ? '<meta property="og:image:alt" content="' + escape(imageAlt) + '">' : "",
          defaultImage ? '<meta property="og:image:width" content="1200">' : "",
          defaultImage ? '<meta property="og:image:height" content="630">' : "",
          '<meta name="twitter:card" content="' + (image ? "summary_large_image" : "summary") + '">',
          image ? '<meta name="twitter:image" content="' + escape(image) + '">' : "",
          image ? '<meta name="twitter:image:alt" content="' + escape(imageAlt) + '">' : "",
          '<meta name="twitter:title" content="' + escape(title) + '">',
          '<meta name="twitter:description" content="' + escape(description) + '">',
          '<meta name="theme-color" content="' + escape(getThemeStyles(styles, theme).colors.background) + '">',
          styles.fontFamily.includes("Orbs Montserrat") ? '<link rel="preload" href="/fonts/orbs-montserrat-latin.woff2" as="font" type="font/woff2" crossorigin>' : "",
          '<style>' + css + '</style>',
          '<link rel="icon" href="' + escape(brand.iconSrc ?? "/favicon.ico") + '">',
          '<link rel="apple-touch-icon" href="' + escape(brand.appleIconSrc ?? brand.iconSrc ?? "/icon.png") + '">',
        ].join("\n    "));
      },
    }],
    server: {
      port: 3000,
      fs: { strict: true },
      proxy: devServer ? createDevProxy() : undefined,
    },
    build: { target: "es2022" },
  };
});
