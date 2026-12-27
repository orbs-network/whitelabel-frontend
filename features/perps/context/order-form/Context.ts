import { createContext } from "react";
import type { SystemConfig } from "@/features/perps/api/tee";
import type { MarginInfo, PriceData } from "@/features/perps/types";
import type { LiquidationEstimate } from "@/features/perps/lib/liquidation";
import type { OrderSizingMMBracket } from "@/features/perps/utils/orderSizing";

export type OrderFormContextValue = {
  marginPayload: {
    marginInfo: MarginInfo;
    liquidationEstimate: LiquidationEstimate | null;
    availableBalance: string;
    rawAvailableBalance: string;
    useStandaloneReserveBudget: boolean;
    selectedOrderPrice: string;
    feeRateBps?: number;
    orderSizingBrackets: OrderSizingMMBracket[];
    orderSizingStepSize?: string;
    // Decimals of the selected venue's size step (HL szDecimals on Hyperliquid).
    orderSizingQuantityPrecision: number;
    // The selected venue's minimum order value in USD, when known.
    orderSizingMinNotional?: string;
    orderSizingPrices: Record<string, PriceData>;
    orderSizingTeeConfig?: SystemConfig;
    currentPrice: number;
    leverage: number;
    effectiveReduceOnly: boolean;
    isLoading: boolean;
  };
};

export const OrderFormContext = createContext<OrderFormContextValue | null>(null);
