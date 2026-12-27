import type { Order, SpotClient } from "@orbs-network/spot-ui";
import type { SpotWalletPort } from "./execution";
import { isMockOrder } from "./mock-orders";
import { acquireSubmissionLock } from "./submission-lock.js";

// Different UI controls may cancel the same order. Share a lock across callers;
// historyKey distinguishes orders from different protocol versions.
const pending = new Set<string>();

function assertCancellableOrder(client: SpotClient, order: Order, account: string) {
  if (isMockOrder(order)) throw new Error("Sample orders are read-only");
  if (
    client.chainId !== order.chainId ||
    order.maker.toLowerCase() !== account.toLowerCase()
  ) {
    throw new Error("Wallet does not match this order");
  }
  if (order.status !== "OPEN") throw new Error("This order is no longer open");
}

/** SDK chooses the contract, ABI and arguments for both legacy and v2 orders. */
export async function cancelOrder(
  client: SpotClient,
  wallet: SpotWalletPort,
  order: Order,
  account: string,
): Promise<`0x${string}`> {
  assertCancellableOrder(client, order, account);
  const key = `${client.apiUrl}:${client.partner}:${order.chainId}:${order.historyKey}`;
  if (pending.has(key)) throw new Error("Cancellation is already pending");
  pending.add(key);
  let releaseWallet: (() => void) | undefined;
  try {
    releaseWallet = acquireSubmissionLock(order);
    await wallet.assertContext(account, client.chainId);
    assertCancellableOrder(client, order, account);
    // Await the confirmed write inside try so the lock is held until it settles.
    return await wallet.cancelOrder(client.getCancelOrderRequest(order));
  } finally {
    releaseWallet?.();
    pending.delete(key);
  }
}
