"use client";

import { OrderStatus, type Order } from "@orbs-network/spot-ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createElement, useState } from "react";
import { useConnection } from "wagmi";
import { spotClientQueryOptions, spotKeys } from "@/lib/spot/queries";
import { isMockOrder } from "@/lib/spot/mock-orders";
import { watchCancelledOrder } from "@/lib/spot/cancel-status";
import { useOrderCancelling } from "./use-order-cancelling";
import { cancelOrder as cancelSdkOrder } from "@/lib/spot/cancellation";
import type { HistoryOrder } from "@/lib/spot/order-tokens";
import { toast } from "sonner";
import { refreshTokenBalances } from "@/lib/balance-client";
import {
  isUserRejectedError,
  dismissTransactionRejectedToast,
} from "@/lib/tx-rejection";
import { useWalletInteractions } from "@/lib/spot/use-wallet-interactions";
import { useSpotPartner } from "@/lib/hooks/use-spot-partner";
import { TradeToastDetails } from "@/components/ui/trade-toast-details";
import type { SpotWalletPort } from "@/lib/spot/execution";
import { useSubmissionPreview, type SubmissionPreview } from "@/lib/submission-preview";
import { createLoadingToast } from "@/lib/loading-toast";
import { useSpotApiUrl } from "@/lib/hooks/use-spot-api-url";
import { DEFAULT_SPOT_API_URL } from "@/lib/spot/api";
import { zeroAddress } from "viem";

const CANCEL_ORDER_TOAST_ID = "spot-cancel-order";

interface CancellationInput {
  order: HistoryOrder;
  address?: string;
  partner: string;
  apiUrl: string;
  wallet: SpotWalletPort;
  toastId: string;
}

function cancellationPreviews(order: Pick<Order, "chainId" | "historyKey" | "maker"> | undefined, apiUrl: string) {
  if (!order) return [];
  return Object.values(useSubmissionPreview.getState().entries).filter(entry =>
    (entry.apiUrl ?? DEFAULT_SPOT_API_URL) === apiUrl && entry.order?.chainId === order.chainId && entry.order.historyKey === order.historyKey &&
    entry.order.maker.toLowerCase() === order.maker.toLowerCase());
}

function cancellationNotification(title: string, preview: SubmissionPreview | undefined, chainId?: number, message?: string) {
  return {
    title,
    description: createElement(TradeToastDetails, {
      input: preview?.input,
      output: preview?.output,
      chainId,
      message,
      transactions: preview?.transactions,
    }),
  };
}

export function useCancelOrder(order: HistoryOrder) {
  const { partner } = useSpotPartner();
  const selectedApiUrl = useSpotApiUrl();
  const apiUrl = order.apiUrl ?? selectedApiUrl;
  const wallet = useWalletInteractions();
  const { address } = useConnection();
  const queryClient = useQueryClient();
  const isOrderCancelling = useOrderCancelling(order);
  const toastId = `${CANCEL_ORDER_TOAST_ID}:${apiUrl}:${partner}:${order.chainId}:${order.maker.toLowerCase()}:${order.historyKey}`;
  const [confirmed, setConfirmed] = useState<{ toastId: string; hash: `0x${string}` }>();
  // Cancellation is a wallet write: start it only from an explicit user action.
  const mutation = useMutation({
    mutationKey: spotKeys.cancellation(partner, order.chainId, order.maker, order.historyKey, apiUrl),
    mutationFn: async ({ order, address, partner, apiUrl, wallet, toastId }: CancellationInput) => {
      if (isMockOrder(order)) throw new Error("Sample orders are read-only");
      if (!order || !address)
        throw new Error("Connect the order's wallet and network to cancel");
      // Keep the submission's scope if the selector or wallet changes while the
      // client loads, the wallet confirms, or history catches up.
      const scope = { partner, apiUrl, chainId: order.chainId, account: address, historyKey: order.historyKey, toastId };
      const client = await queryClient.fetchQuery(spotClientQueryOptions(scope.partner, scope.chainId, true, scope.apiUrl));
      const cached = queryClient.getQueryData<Order[]>(spotKeys.orders(scope.partner, "all", scope.account, scope.apiUrl));
      const latest = cached?.find(item => item.chainId === scope.chainId && item.historyKey === scope.historyKey) ?? order;
      const hash = await cancelSdkOrder(client, wallet, latest, scope.account);
      // Retain receipt links with the captured submission details even after
      // its form closes, so later notifications include confirmed transactions.
      for (const preview of cancellationPreviews(latest, scope.apiUrl)) {
        useSubmissionPreview.getState().upsert({
          ...preview,
          transactions: [{ label: "Cancellation transaction", hash }],
        });
      }
      setConfirmed({ toastId: scope.toastId, hash });
      return {
        ...scope,
        hash,
      };
    },
    retry: false,
    onMutate: ({ toastId, order, apiUrl }) => {
      setConfirmed(undefined);
      const loadingToast = createLoadingToast(toastId);
      const notification = cancellationNotification("Cancelling order…", cancellationPreviews(order, apiUrl)[0], order.chainId);
      loadingToast.show(notification.title, { description: notification.description });
      return { toastId, loadingToast };
    },
    onSuccess: async (result, _variables, context) => {
      const preview = cancellationPreviews({ chainId: result.chainId, historyKey: result.historyKey, maker: result.account }, result.apiUrl)[0];
      const details = cancellationNotification("Confirming order cancellation…", preview, result.chainId);
      const notification = {
        id: result.toastId,
        description: preview ? details.description : createElement(TradeToastDetails, {
          chainId: result.chainId,
          transactions: [{ label: "Cancellation transaction", hash: result.hash }],
        }),
      };
      const loadingToast = context?.loadingToast ?? createLoadingToast(result.toastId);
      loadingToast.show(details.title, { description: notification.description });
      const refresh = watchCancelledOrder(queryClient, result);
      void refreshTokenBalances(queryClient, result.chainId, result.account, [zeroAddress,
        _variables.order.srcTokenAddress, _variables.order.dstTokenAddress,
      ]).catch(() => { /* A balance refresh cannot undo a confirmed cancellation. */ });
      const status = await refresh.finished;
      if (status === OrderStatus.Cancelled) {
        toast.success("Order cancelled", notification);
      } else if (status === OrderStatus.Completed) {
        toast.info("Order already filled", notification);
      } else if (status === OrderStatus.Expired) {
        toast.info("Order expired", notification);
      } else {
        toast.dismiss(result.toastId);
      }
    },
    onError: (error, variables, context) => {
      const id = context?.toastId;
      if (isUserRejectedError(error)) {
        dismissTransactionRejectedToast({ id });
      } else {
        const preview = cancellationPreviews(variables.order, variables.apiUrl)[0];
        const notification = cancellationNotification("Cancel failed", preview, variables.order.chainId, error.message);
        toast.error(notification.title, {
          id,
          description: preview ? notification.description : error.message,
        });
      }
    },
  });
  return {
    cancelOrder: (_variables?: void, options?: Parameters<typeof mutation.mutate>[1]) =>
      mutation.mutate({ order, address, partner, apiUrl, wallet, toastId }, options),
    isLoading: mutation.isPending || isOrderCancelling,
    transactionHash: confirmed?.toastId === toastId ? confirmed.hash : undefined,
  };
}
