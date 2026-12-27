import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeEventTopics, erc20Abi, toHex } from "viem";
import { settledFees } from "../features/order-history/settled-fees.ts";

const address = n => toHex(n, { size: 20 });
const token = address(1), recipient = address(2), wallet = address(3);
const hash = toHex(4, { size: 32 });
const order = {
  dstTokenAddress: token, fills: [{ txHash: hash, outAmount: "995" }],
  rawOrder: {
    metadata: { protocolFee: { wallet, feeBps: 50 } },
    order: { witness: { output: { recipient } } },
  },
};
const transfer = (to, amount, from = address(5)) => ({
  address: token,
  topics: encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from, to } }),
  data: toHex(amount, { size: 32 }),
});
const receipt = { status: "success", transactionHash: hash, logs: [transfer(recipient, 995), transfer(wallet, 5)] };

test("fees come from matched settlement transfers", () => {
  assert.equal(settledFees(order, [receipt]).protocol, "5");
  const hash2 = toHex(6, { size: 32 });
  const multi = { ...order, fills: [...order.fills, { txHash: hash2, outAmount: "995" }] };
  assert.equal(settledFees(multi, [receipt, { ...receipt, transactionHash: hash2 }]).protocol, "10");
  assert.equal(settledFees(multi, [receipt]), undefined);
});

test("unconfirmed, unrelated, duplicate and ambiguous transfers cannot supply fees", () => {
  for (const logs of [[], [transfer(recipient, 994), transfer(wallet, 5)], [...receipt.logs, transfer(wallet, 5)],
    [transfer(recipient, 995), transfer(wallet, 5, address(8))]]) {
    assert.equal(settledFees(order, [{ ...receipt, logs }])?.protocol, undefined);
  }
  assert.equal(settledFees(order, [{ ...receipt, status: "reverted" }]), undefined);
});
