import { Partners } from "@orbs-network/spot-ui";

export function isSpotPartnerIdentifier(value: unknown): value is string {
  if (typeof value !== "string") return false;
  // Existing SDK identifiers can contain separators. Portal-issued IDs also support Unicode.
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value) ||
    (value.length <= 80 && /^[\p{L}\p{M}\p{N}]+$/u.test(value));
}

export function getConfiguredSpotPlatform() {
  const platform = typeof document === "undefined"
    ? process.env.VITE_SPOT_DEX_ID : document.documentElement.dataset.spotPlatform;
  return platform?.trim() || undefined;
}

export function getActiveSpotPartner() {
  if (getConfiguredSpotPlatform()) return Partners.Launch;
  const partner = typeof document === "undefined"
    ? process.env.VITE_SPOT_PARTNER : document.documentElement.dataset.spotPartner;
  const name = partner?.trim() || Partners.Launch;
  if (!isSpotPartnerIdentifier(name)) {
    throw new Error("VITE_SPOT_PARTNER must be a valid Spot partner identifier");
  }
  // The SDK accepts configured partner identifiers even before its enum is updated.
  return name as Partners;
}

// Spot switches any client with a platform ID to the launch partner.
export function getSpotPlatform(partner: string): string | undefined {
  if (partner !== Partners.Launch) return undefined;
  if (typeof window !== "undefined" && process.env.VITE_DEVELOPER_TOOLS !== "false") {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("platformId")?.trim();
    if (params.get("debug") === "true" && isSpotPartnerIdentifier(id)) return id;
  }
  return getConfiguredSpotPlatform();
}
