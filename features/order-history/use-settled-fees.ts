import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isHash, type TransactionReceipt } from "viem";
import type { Order } from "@orbs-network/spot-ui";
import { transactionReceiptQueryOptions } from "@/lib/hooks/use-get-transaction-receipt";
import { settledFees } from "./settled-fees";

export function useSettledFees(order: Order, enabled: boolean) {
  const client = useQueryClient();
  const hashes = order.fills.map(fill => fill.txHash);
  return useQuery({
    queryKey: ["order-fees", order.chainId, order.historyKey, hashes],
    enabled: enabled && hashes.length > 0 && hashes.every(hash => hash && isHash(hash)),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }) => {
      const receipts: TransactionReceipt[] = [];
      for (const hash of hashes) {
        signal.throwIfAborted();
        if (!isHash(hash)) return null;
        receipts.push(await client.fetchQuery(transactionReceiptQueryOptions(order.chainId, hash)));
      }
      return settledFees(order, receipts) ?? null;
    },
  }).data;
}
