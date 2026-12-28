import { getTxReceipt } from "../get-tx-receipt";
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useConnection } from "wagmi";

export class TransactionRevertedError extends Error {}

export function transactionReceiptQueryOptions(
  chainId: number | undefined,
  hash: `0x${string}`,
) {
  return queryOptions({
    queryKey: ["transaction-receipt", chainId, hash],
    queryFn: async ({ signal }) => {
      if (!chainId) throw new Error("Chain is not connected");
      // Wait for two confirmations, keeping the receipt in viem's native format.
      const deadline = Date.now() + 180_000;
      while (Date.now() < deadline) {
        signal.throwIfAborted();
        const receipt = await getTxReceipt(chainId, hash, signal);
        if (!receipt) {
          await new Promise<void>((resolve, reject) => {
            signal.throwIfAborted();
            const abort = () => { clearTimeout(timer); reject(signal.reason); };
            const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, 2_000);
            signal.addEventListener("abort", abort, { once: true });
          });
          continue;
        }
        if (receipt.status === "reverted") throw new TransactionRevertedError("Transaction failed");
        if (receipt.status !== "success") throw new Error("Invalid transaction receipt");
        return receipt;
      }
      throw new Error("Transaction is still pending. Check the explorer before retrying.");
    },
    // Reuse a successful confirmation when another step asks about the same hash.
    // Reverted/failed reads throw above and never become successful cached data.
    staleTime: Infinity,
    retry: false,
  });
}

/** Confirmation is an on-demand read; deduplicate it by chain and transaction hash. */
export function useGetTransactionReceipt() {
  const { chainId } = useConnection();
  const queryClient = useQueryClient();
  return useCallback(
    (hash: `0x${string}`) =>
      queryClient.fetchQuery(transactionReceiptQueryOptions(chainId, hash)),
    [chainId, queryClient],
  );
}
