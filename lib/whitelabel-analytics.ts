import { resolveDefaultApiUrl } from "@/features/perps/config/apiEndpoints";
import { PARTNER_ID } from "@/features/perps/config/partners/identity";
import { resolvePublicEnvironment } from "@/features/perps/config/partners/environment";
import { isDeveloperPlaygroundPath } from "./developer-routes";
import { getActiveSpotPartner, getConfiguredSpotPlatform } from "./partners/spot";
import type { PartnerConfig } from "./partners/types";
import { isPerpsRoute, perpsEnabled, spotEnabled } from "./products";
import { getSpotPlatformStatus } from "./whitelabel-approval";
import { isSpotDebugMode } from "./spot/api";

const BI_ENDPOINT = "https://bi.orbs.network/putes/whitelabel-ui";
const anonymous = { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" } as const;

async function spotStatus(id: string | undefined) {
  if (!spotEnabled) return { spotStatus: "disabled" };
  if (!id) return { spotStatus: "unconfigured" };
  const platform = await getSpotPlatformStatus(id);
  if (!platform.found) return { spotStatus: "not_found", spotIdActive: false };
  if (platform.feeBps === undefined) return { spotStatus: "unknown" };
  return { spotStatus: "configured", spotIdActive: true, spotFeeBps: platform.feeBps };
}

// Keep background reads separate from the trading client's availability alerts.
async function perpsStatus(id: string, dev: boolean) {
  if (!perpsEnabled) return { perpsStatus: "disabled" };
  if (!id) return { perpsStatus: "unconfigured" };
  const api = resolveDefaultApiUrl(dev);
  const response = await fetch(`${api}/api/v1/referrals/check/${encodeURIComponent(id)}?partnerId=${encodeURIComponent(PARTNER_ID)}`, {
    ...anonymous, signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) return { perpsStatus: "unknown" };
  const data = await response.json();
  if (typeof data?.valid !== "boolean" || ("partnerId" in data && data.partnerId !== PARTNER_ID) ||
      ("code" in data && (typeof data.code !== "string" || data.code.trim().toUpperCase() !== id))) {
    return { perpsStatus: "unknown" };
  }
  return { perpsStatus: data.valid ? "registered" : "pending", perpsIdActive: data.valid };
}

/** Called once at document startup, outside React and client-side routing. */
export async function trackWhitelabelLoad(app: PartnerConfig, dev: boolean) {
  try {
    const { origin, pathname, search } = window.location;
    if (isDeveloperPlaygroundPath(pathname) || isSpotDebugMode(new URLSearchParams(search))) return;

    const spotDexId = spotEnabled ? getConfiguredSpotPlatform() : undefined;
    const { affiliateId: perpsDexId } = resolvePublicEnvironment({
      VITE_PERPS_DEX_ID: perpsEnabled ? process.env.VITE_PERPS_DEX_ID : undefined,
    });
    const event = {
      _id: crypto.randomUUID(),
      eventName: "whitelabel.loaded",
      eventTimestampMillis: Date.now(),
      origin,
      dev,
      appId: app.id,
      appName: app.brand.name,
      builderName: app.brand.builderName,
      defaultTheme: app.defaultTheme,
      initialProduct: isPerpsRoute(pathname) ? "perps" : "spot",
      spotEnabled,
      spotPartner: spotEnabled ? getActiveSpotPartner() : undefined,
      spotDexId,
      perpsEnabled,
      perpsPartner: perpsEnabled ? PARTNER_ID : undefined,
      perpsDexId: perpsDexId || undefined,
    };
    const [spot, perps] = await Promise.all([
      spotStatus(spotDexId).catch(() => ({ spotStatus: "unknown" })),
      perpsStatus(perpsDexId, dev).catch(() => ({ perpsStatus: "unknown" })),
    ]);
    await fetch(BI_ENDPOINT, {
      ...anonymous, method: "POST", keepalive: true, signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...event, ...spot, ...perps }),
    });
  } catch {
    // Telemetry must never affect startup or trading.
  }
}
