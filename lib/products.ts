export const spotEnabled = process.env.NEXT_PUBLIC_ENABLE_SPOT !== "false";
export const perpsEnabled = process.env.NEXT_PUBLIC_ENABLE_PERPS !== "false";
export const tradingHome = perpsEnabled ? "/trade/BTC" : "/swap";
