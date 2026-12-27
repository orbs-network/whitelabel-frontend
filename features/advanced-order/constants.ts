import { OrderType, TimeUnit } from "@orbs-network/spot-ui";

export const DURATION_OPTIONS = [
  { text: "Minutes", value: TimeUnit.Minutes },
  { text: "Hours", value: TimeUnit.Hours },
  { text: "Days", value: TimeUnit.Days },
] as const;

export const ORDER_META = {
  [OrderType.TWAP]: {
    titleKey: "twap",
  },
  [OrderType.LIMIT]: {
    titleKey: "limit",
  },
  [OrderType.STOP_LOSS]: {
    titleKey: "stopLoss",
  },
  [OrderType.TAKE_PROFIT]: {
    titleKey: "takeProfit",
  },
} as const;

export const CREATE_ORDER_TOAST_ID = "spot-create-order";
