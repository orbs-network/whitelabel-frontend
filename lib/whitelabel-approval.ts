import { PUBLIC_API_URL } from "@/features/perps/config/apiEndpoints";

function publicRead() {
  return {
    mode: "cors", cache: "no-store", credentials: "omit", redirect: "error",
    referrerPolicy: "no-referrer", signal: AbortSignal.timeout(3000),
  } as const;
}

async function readSpotPlatform(id: string) {
  const response = await fetch(`https://agents-sink.orbs.network/platforms/${encodeURIComponent(id)}`, publicRead());
  if (response.status === 404) return { approved: false, found: false };
  if (response.status !== 200) throw new Error("Spot approval unavailable");
  const data = await response.json();
  // Match the Portal's case-sensitive approval check independently of the fee.
  const approved = data?.partner_id === id && (data.uuid === undefined || data.uuid === id);
  const fee = data?.feeBps;
  const feeBps = typeof fee === "number" && Number.isFinite(fee) && fee >= 0 && fee <= 10000 ? fee : undefined;
  return { approved, found: true, feeBps };
}

// The startup event and the footer can request the same platform concurrently.
const pending = new Map<string, ReturnType<typeof readSpotPlatform>>();
export function getSpotPlatformStatus(id: string) {
  const existing = pending.get(id);
  if (existing) return existing;
  const request = readSpotPlatform(id).finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}

export async function isPerpsOriginAllowed() {
  // The browser enforces the server's origin policy. The dev proxy skips that check.
  const response = await fetch(`${PUBLIC_API_URL}/health`, publicRead());
  return response.type === "cors" && response.ok;
}
