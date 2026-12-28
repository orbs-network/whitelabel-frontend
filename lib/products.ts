export const spotEnabled = process.env.VITE_ENABLE_SPOT !== "false";
export const perpsEnabled = process.env.VITE_ENABLE_PERPS !== "false";
export const portfolioPath = "/trade/portfolio";
export const tradingHome = perpsEnabled ? "/trade/BTC" : "/swap";
export const unknownRouteFallback = spotEnabled ? "/swap" : tradingHome;

export function isPerpsRoute(pathname: string) {
  return perpsEnabled && (!spotEnabled || pathname === "/" || /^\/(trade|portfolio)(\/|$)/i.test(pathname));
}

/** Internal navigation keeps the active chain and the mobile viewer address. */
export function perpsHomeHref(search: string) {
  const current = new URLSearchParams(search);
  const params = new URLSearchParams();
  for (const key of ["chain", "v", "readonly"]) {
    const value = current.get(key);
    if (value) params.set(key, value);
  }
  return params.size ? `${tradingHome}?${params}` : tradingHome;
}

/** A shared position links to its market without any account or session parameters. */
export function publicMarketUrl(origin: string, path: string, chainId: number, venue?: string) {
  const url = new URL(origin);
  url.pathname = path;
  url.searchParams.set("chain", String(chainId));
  if (venue) url.searchParams.set("venue", venue);
  return url.href;
}
