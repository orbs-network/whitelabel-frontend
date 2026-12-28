export function parseRpcUrl(value: string): URL | undefined {
  try {
    const url = new URL(value);
    if (url.username || url.password || (url.protocol !== "https:" && url.protocol !== "http:")) return;
    return url;
  } catch { return; }
}

/** A chain-aware gateway is optional when per-chain endpoints are configured. */
export function getRpcGateway(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!parseRpcUrl(value)) throw new Error("VITE_RPC_GATEWAY must be a valid HTTP(S) URL");
  return value;
}

/** Parse per-chain RPC endpoints for browser reads. */
export function getRpcUrls(raw: string | undefined): Record<string, string> | undefined {
  if (!raw) return undefined;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error("VITE_RPC_URLS must be a JSON object mapping chain IDs to URLs"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("VITE_RPC_URLS must be a JSON object mapping chain IDs to URLs");
  const entries = Object.entries(value);
  if (!entries.length) throw new Error("VITE_RPC_URLS must contain at least one chain URL");
  for (const [chain, endpoint] of entries) {
    if (!/^[1-9]\d*$/.test(chain) || !Number.isSafeInteger(Number(chain)) || typeof endpoint !== "string") {
      throw new Error("VITE_RPC_URLS must map positive chain IDs to HTTP(S) URLs");
    }
    if (!parseRpcUrl(endpoint)) throw new Error(`VITE_RPC_URLS has an invalid URL for chain ${chain}`);
  }
  return value as Record<string, string>;
}
