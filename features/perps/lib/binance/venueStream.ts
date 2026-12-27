import { BINANCE_CONFIG } from "@/features/perps/config/constants";

// Only the backend's verified native-feed network may select an MV stream.
// The UI's legacy price-source preference is intentionally not consulted.
export function getBinanceVenueStreamConfig(network?: string) {
  return network === "mainnet" || network === "testnet"
    ? BINANCE_CONFIG[network]
    : undefined;
}
