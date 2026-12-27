import type { NextConfig } from "next";
import { getRpcGateway, getRpcUrls } from "./lib/rpc-config";

import { perpsEnabled, spotEnabled, tradingHome } from "./lib/products";

if (!spotEnabled && !perpsEnabled) {
  throw new Error("Enable at least one product with NEXT_PUBLIC_ENABLE_SPOT or NEXT_PUBLIC_ENABLE_PERPS.");
}

const spotDocsUrl = (
  process.env.NEXT_PUBLIC_SPOT_DOCS_URL ||
  "https://docs.orbs.com"
).replace(/\/$/, "");

const rpcUrls = getRpcUrls();
const rpcGateway = getRpcGateway();

const nextConfig: NextConfig = {
  agentRules: false,
  env: {
    // Public by design. Both products use the same build-time trading ID.
    NEXT_DEX_ID: process.env.NEXT_DEX_ID?.trim() ?? "",
    NEXT_PUBLIC_TRADING_NAME: process.env.APP_NAME || "Orbs",
    NEXT_PUBLIC_TRADING_LOGO: process.env.APP_LOGO_URL ||
      (process.env.APP_NAME || process.env.APP_ID ? "" : "/orbs-logo.svg"),
    NEXT_PUBLIC_BUILDER_NAME: process.env.APP_BUILDER_NAME ?? "",
    // Publish network IDs only; the corresponding RPC URLs stay server-side.
    NEXT_PUBLIC_RPC_CHAIN_IDS: rpcGateway ? "" : Object.keys(rpcUrls ?? {}).join(","),
  },
  devIndicators: false,
  // Deploy runtime variables separately; local env files must not become
  // function dependencies that conflict with .vercelignore during upload.
  outputFileTracingExcludes: {
    "*": [".env*"],
  },
  async redirects() {
    const routes = ["/", "/trade"];
    if (!spotEnabled) routes.push("/swap/:path*", "/orders/:path*", "/dev/:path*", "/developers/:path*");
    if (!perpsEnabled) routes.push("/trade/:path+", "/portfolio/:path*", "/explorer/:path*");
    const trading = routes.map(source => ({
      source, destination: tradingHome, permanent: false,
    }));
    if (!spotEnabled || process.env.NEXT_PUBLIC_DEVELOPER_TOOLS === "false") return trading;
    return [
      ...trading,
      {
        destination: `${spotDocsUrl}/advanced-orders/direct`,
        permanent: true,
        source: "/developers/liquidity-hub",
        has: [{ type: "query", key: "debug", value: "true" }],
      },
      {
        destination: `${spotDocsUrl}/advanced-orders/direct`,
        permanent: true,
        source: "/developers/orders-sink",
        has: [{ type: "query", key: "debug", value: "true" }],
      },
      {
        destination: `${spotDocsUrl}/advanced-orders/direct`,
        permanent: true,
        source: "/developers/orders-sink/direct",
        has: [{ type: "query", key: "debug", value: "true" }],
      },
      {
        destination: `${spotDocsUrl}/advanced-orders/react`,
        permanent: true,
        source: "/developers/orders-sink/react",
        has: [{ type: "query", key: "debug", value: "true" }],
      },
    ];
  },
  serverExternalPackages: ["pino", "thread-stream"],
};

export default nextConfig;
