import { erc20Abi, parseEventLogs, zeroAddress, type TransactionReceipt } from "viem";
import type { Order } from "@orbs-network/spot-ui";

// Only count output-token transfers from the same payer as this fill.
// A quoted fee or a percentage applied to net proceeds is not a receipt.
export function settledFees(order: Order, receipts: TransactionReceipt[]) {
  if (!order.rawOrder || !("order" in order.rawOrder) || !order.fills.length ||
      receipts.length !== order.fills.length || new Set(receipts.map(r => r.transactionHash)).size !== receipts.length) return;
  const { metadata, order: signed } = order.rawOrder;
  const recipient = signed.witness.output.recipient.toLowerCase();
  const protocol = metadata.protocolFee?.wallet?.toLowerCase();
  const platform = metadata.platform?.wallet?.toLowerCase();
  if (protocol === platform) return;
  const totals = { protocol: 0n, platform: 0n };
  const roles = { protocol, platform };
  const missing = new Set<string>();
  for (const [index, receipt] of receipts.entries()) {
    const fill = order.fills[index];
    if (receipt.status !== "success" || receipt.transactionHash.toLowerCase() !== fill.txHash.toLowerCase()) return;
    const transfers = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs })
      .filter(log => log.address.toLowerCase() === order.dstTokenAddress.toLowerCase())
      .map(log => log.args);
    const payments = transfers.filter(t => t.to.toLowerCase() === recipient);
    if (payments.length !== 1 || payments[0].value.toString() !== fill.outAmount) return;
    for (const role of ["protocol", "platform"] as const) {
      const wallet = roles[role];
      if (!wallet || wallet === zeroAddress || wallet === recipient) continue;
      const fees = transfers.filter(t => t.from === payments[0].from && t.to.toLowerCase() === wallet);
      if (fees.length === 1) totals[role] += fees[0].value;
      else missing.add(role);
    }
  }
  return {
    protocol: !missing.has("protocol") && totals.protocol > 0n ? totals.protocol.toString() : undefined,
    platform: !missing.has("platform") && totals.platform > 0n ? totals.platform.toString() : undefined,
  };
}
