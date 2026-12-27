import { useTradingWriteQueue } from "./useTradingWriteQueue";
import { useAffiliateGate } from "../useAffiliateGate";
import { useUnpricedSymbols } from "../useSymbolAdjustment";
import { adjustmentMessage, getMarketAdjustment, isSymbolUnpriced } from "../../lib/symbolAdjustment";
import type { Position, PriceData } from "../../types";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSubmitOrder } from "./useSubmitOrder";
import { marketIDFromPosition } from "@/features/perps/utils/venueMarkets";
import { useCancelOrder } from "./useCancelOrder";
import { useUserAccount } from "../useUserAccount";
import { useMarkets } from "../useMarkets";
import { DEFAULT_PRICE_SOURCE } from "@/features/perps/config/constants";
import {
  BINANCE_CONFIG,
} from "@/features/perps/config/constants";
import { fetchOrderBookSnapshot } from "@/features/perps/api/book";
import { getVenueDepthSnapshot } from "@/features/perps/api/multivenue";
import { getDisplaySymbol } from "@/features/perps/lib/utils";
import type { SystemConfig } from "@/features/perps/api/tee";
import {
  closeAllPositionsAtMid,
  formatCloseAllFailures,
} from "@/features/perps/components/bottom-tabs/ClosePositionModals/utils";
import {
  type CloseAllMethod,
  cancelOrdersSettled,
  countRejectedSettledResults,
  getCloseAllOrdersToCancel,
  getPositionTpSlOrders,
} from "./closeAllOrders";
import { useOnOrdersChangeCallback } from "./useOnOrdersChangeCallback";
import { useVenuePricesFor } from "../useVenuePrices";
import { useTeeConfig } from "../useTeeConfig";
import {
  DEFAULT_TRADING_FEE_RATE_BPS,
  resolveFeeRateBps,
} from "@/features/perps/lib/margin";
import {
  buildReversePositionOrders,
  evaluateReversePositionPreflight,
  executeReversePosition,
  ReversePositionError,
} from "./reversePosition";
import { orderFailureReason } from "@/features/perps/utils/orderFailureReason";
import { useOrderOperationsStore } from "@/features/perps/stores/orderOperationsStore";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

export type { CloseAllMethod } from "./closeAllOrders";

const EMPTY_PRICES: Record<string, PriceData> = {};

// The lane's committed TEE symbol config (Binance tick), matched the same way
// useSymbolConfig matches it.
function findSymbolConfig(config: SystemConfig | undefined, symbol: string) {
  const target = getDisplaySymbol(symbol);
  return Object.entries(config?.symbolConfigs ?? {}).find(
    ([key]) => getDisplaySymbol(key) === target,
  )?.[1];
}

export const useReversePosition = () => {
  const { t } = useTranslation();
  const createQueue = useTradingWriteQueue();
  const { mutateAsync: submitOrder } = useSubmitOrder();
  const { mutateAsync: cancelOrder } = useCancelOrder();
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const { data: userAccount, refetch: refetchUser } = useUserAccount();
  const ensureAffiliate = useAffiliateGate();
  const { data: markets } = useMarkets();
  const unpriced = useUnpricedSymbols();
  // Reversing prices only the account's positions and open orders.
  const { data: prices = EMPTY_PRICES } = useVenuePricesFor(
    [...(userAccount?.positions ?? []), ...(userAccount?.orders ?? [])]);
  const { data: teeConfig } = useTeeConfig();
  const beginOrderReplacement = useOrderOperationsStore(
    (state) => state.beginOrderReplacement,
  );
  const endOrderReplacement = useOrderOperationsStore(
    (state) => state.endOrderReplacement,
  );

  return useMutation({
    mutationFn: async (position: Position) => {
      const orders = buildReversePositionOrders(position);
      if (!orders) {
        throw new Error(t("Position size is unavailable"));
      }

      const toastId = toast.loading(t("Reverse order submitted"));
      let refreshPaused = false;
      let tpSlCancelled = 0;
      const feeRateBps =
        resolveFeeRateBps(teeConfig, userAccount?.feeTier ?? 0) ??
        DEFAULT_TRADING_FEE_RATE_BPS;

      try {
        const adjustment = getMarketAdjustment(markets, position.symbol);
        if (adjustment) throw new Error(t(adjustmentMessage(adjustment)));
        if (userAccount?.positions.some(item => isSymbolUnpriced(unpriced, item.symbol))) {
          throw new Error(t("Latest mark price unavailable"));
        }
        const preflight = evaluateReversePositionPreflight({
          position,
          positions: userAccount?.positions ?? [],
          pendingOrders: userAccount?.orders ?? [],
          prices,
          balance: userAccount?.accountSummary.balance ?? 0n,
          leveragePreferences: userAccount?.leveragePreferences ?? {},
          teeConfig,
          feeRateBps,
        });
        if (!preflight.canReverse) {
          throw new Error(
            t(preflight.reason ?? "Cannot reverse position"),
          );
        }

        await ensureAffiliate();
        refreshPaused = true;
        beginOrderReplacement();
        // The old position's TP/SL would otherwise stay attached to the new,
        // opposite position. They are cancelled before the close leg; if one
        // cannot be cancelled the reverse stops here, before any leg is sent.
        // Venue-qualified (multi-venue) positions only: on a legacy lane the
        // TEE removes a closed position's TP/SL itself.
        const tpSlOrders = position.venue
          ? getPositionTpSlOrders(position, userAccount?.orders ?? [])
          : [];
        const enqueue = createQueue();
        if (tpSlOrders.length > 0) {
          const cancelled = await cancelOrdersSettled(tpSlOrders, (input) =>
            enqueue(() => cancelOrder(input)),
          );
          tpSlCancelled = tpSlOrders.length - cancelled.failed;
          if (cancelled.failed > 0) {
            throw new Error(
              `${t("The position's TP/SL orders could not be cancelled; position not reversed")}: ${orderFailureReason(cancelled.firstError, t)}`,
            );
          }
        }
        // The opening order is sent only once the close is confirmed filled
        // (a 202 RECONCILING close is awaited in the user state first), and
        // "Position reversed" is shown only once the open is confirmed.
        const result = await executeReversePosition(position, orders, {
          submitOrder: (input) => enqueue(() => submitOrder({ input, confirmViaPositions: true })),
          fetchPositions: async () => {
            // A failed refetch keeps the cached (possibly stale) data; it
            // must not count as a reading of the committed state.
            const result = await refetchUser();
            if (result.isError) throw result.error;
            return result.data?.positions;
          },
          failureReason: (error) => orderFailureReason(error, t),
          t,
          onWaiting: (stage) => {
            toast.loading(
              t(
                stage === "close"
                  ? "Close submitted. Waiting for fill confirmation."
                  : "Order submitted. Waiting for fill confirmation.",
              ),
              { id: toastId },
            );
          },
        });
        await refetchOrders();
        if (result.partialOpen) {
          toast.warning(
            t("Position reversed, but the opening order was only partially filled"),
            { id: toastId, duration: 6000 },
          );
        } else {
          toast.success(t("Position reversed"), {
            id: toastId,
            duration: 4000,
          });
        }
        return result.response;
      } catch (error) {
        if (refreshPaused) {
          try {
            await refetchOrders();
          } catch (refetchError) {
            console.error(refetchError);
          }
        }
        if (error instanceof ReversePositionError && error.stage === "open") {
          toast.error(
            `${t("Closed, but the new position failed to open")}: ${error.reason}`,
            { id: toastId, duration: 8000 },
          );
        } else if (error instanceof ReversePositionError) {
          toast.error(t("Close not confirmed; position not reversed"), {
            id: toastId,
            description:
              tpSlCancelled > 0
                ? `${error.reason} ${t("The position's TP/SL orders were cancelled; set them again if you keep the position.")}`
                : error.reason,
            duration: 8000,
          });
        } else {
          toast.error(t("Reverse failed"), {
            id: toastId,
            description: error instanceof Error ? error.message : undefined,
            duration: 6000,
          });
        }
        throw error;
      } finally {
        if (refreshPaused) {
          endOrderReplacement();
        }
      }
    },
    onError: (error) => {
      console.error("Failed to reverse position:", error);
    },
  });
};

export const useCloseAllPositions = () => {
  const { t } = useTranslation();
  const createQueue = useTradingWriteQueue();
  const { mutateAsync: submitOrder } = useSubmitOrder();
  const { mutateAsync: cancelOrder } = useCancelOrder();
  const { mutateAsync: refetchOrders } = useOnOrdersChangeCallback();
  const { data: userAccount } = useUserAccount();
  const { data: markets } = useMarkets();
  const { data: teeConfig } = useTeeConfig();
  const priceSource = DEFAULT_PRICE_SOURCE;
  const beginOrderReplacement = useOrderOperationsStore(
    (state) => state.beginOrderReplacement,
  );
  const endOrderReplacement = useOrderOperationsStore(
    (state) => state.endOrderReplacement,
  );

  return useMutation({
    mutationFn: async ({
      onSuccess,
      method,
    }: {
      method: CloseAllMethod;
      onSuccess: () => void;
    }) => {
      const positions = userAccount?.positions ?? [];
      const orders = userAccount?.orders ?? [];
      if (positions.length === 0) return;
      beginOrderReplacement();

      const toastId = toast.loading(
        method === "market"
          ? t("Closing all positions at market price...")
          : t("Closing all positions at mid price..."),
      );

      try {
        const ordersToCancel = getCloseAllOrdersToCancel(
          positions,
          orders,
          method,
        );
        const enqueue = createQueue();
        const { failed: failedCancels } = await cancelOrdersSettled(
          ordersToCancel,
          (input) => enqueue(() => cancelOrder(input)),
        );
        if (failedCancels > 0) {
          await refetchOrders();
          const message = `${failedCancels} ${t("existing close order(s) failed to cancel")}`;
          toast.error(message, { id: toastId, duration: 4000 });
          throw new Error(message);
        }

        let failed: number;
        let failureDetail: string | undefined;

        if (method === "market") {
          const results = await Promise.allSettled(
            positions.map((position) => {
              const side = position.quantity > 0n ? "SELL" : "BUY";
              const absQuantity =
                position.quantity > 0n ? position.quantity : -position.quantity;
              return enqueue(() => submitOrder({
                input: {
                  symbol: position.symbol,
                  market: marketIDFromPosition(position),
                  orderType: "MARKET",
                  side,
                  quantity: absQuantity,
                  closePosition: true,
                },
              }));
            }),
          );
          failed = countRejectedSettledResults(results);
          failureDetail = results.flatMap((result, index) => result.status === "rejected"
            ? [`${positions[index].symbol}: ${orderFailureReason(result.reason, t)}`] : []).join("; ");
        } else {
          // Each position is priced from its own venue's book and tick.
          const restUrl = BINANCE_CONFIG[priceSource].futuresRestUrl;
          const { failures } = await closeAllPositionsAtMid(
            positions,
            {
              enqueue,
              fetchVenueDepth: (market) => getVenueDepthSnapshot(market),
              fetchLegacyBook: (symbol) =>
                fetchOrderBookSnapshot(restUrl, symbol),
              binanceTickSize: (symbol) => ({
                tickSize: findSymbolConfig(teeConfig, symbol)?.tickSize,
                pricePrecision:
                  markets?.find((m) => m.symbol === symbol)?.pricePrecision ?? 2,
              }),
              submitOrder: (input) => submitOrder({ input }),
            },
            (error) => orderFailureReason(error, t),
          );
          failed = failures.length;
          failureDetail = failures.length
            ? formatCloseAllFailures(failures)
            : undefined;
        }

        await refetchOrders();
        if (failed > 0) {
          toast.error(
            `${failed} ${t("position(s) failed to close")}`,
            {
              id: toastId,
              description: failureDetail,
              duration: failureDetail ? 8000 : 4000,
            },
          );
        } else {
          toast.success(
            method === "market"
              ? t("Close all positions at market price")
              : t("Placed orders to close all positions at mid price"),
            { id: toastId, duration: 4000 },
          );
        }
        onSuccess();
      } finally {
        endOrderReplacement();
      }
    },
  });
};
