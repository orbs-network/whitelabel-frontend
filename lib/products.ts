export const spotEnabled = process.env.VITE_ENABLE_SPOT !== "false";
export const perpsEnabled = process.env.VITE_ENABLE_PERPS !== "false";
export const portfolioPath = "/trade/portfolio";
export const tradingHome = perpsEnabled ? "/trade/BTC" : "/swap";

export function isPerpsRoute(pathname: string) {
  return perpsEnabled && (!spotEnabled || pathname === "/" || /^\/(trade|portfolio)(\/|$)/i.test(pathname));
}
