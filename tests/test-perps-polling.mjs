import assert from "node:assert/strict";
import test from "node:test";
import { accountPollInterval, detectFills, fillKey } from "../features/perps/lib/accountPolling.ts";
import { consumeLocalFill, recordLocalFill } from "../features/perps/stores/orderOperationsStore.ts";

test("account refresh rate follows exposure and pauses during replacement", () => {
  const idle = { positions: [], orders: [] };
  assert.equal(accountPollInterval(idle, false), 15000);
  assert.equal(accountPollInterval({ ...idle, orders: [{}] }, false), 4000);
  assert.equal(accountPollInterval({ ...idle, positions: [{}] }, false), 4000);
  assert.equal(accountPollInterval({ ...idle, orders: [{}] }, true), false);
});

test("initial history is silent and new fills are ordered without replays", () => {
  const initial = detectFills(undefined, [{ id: 5 }, { id: 4 }]);
  assert.deepEqual(initial, { latest: 5, fills: [] });
  const next = detectFills(initial.latest, [7, 6, 6, 5, 4, 3].map(id => ({ id })));
  assert.deepEqual(next.fills.map(row => row.id), [6, 7]);
  assert.deepEqual(detectFills(next.latest, [{ id: 7 }, { id: 1 }]).fills, []);
  assert.equal(detectFills(next.latest, []).latest, 7);
  assert.equal(detectFills(detectFills(undefined, []).latest, [{ id: 1 }]).fills.length, 1);
});

test("a local confirmation suppresses only one matching notification", () => {
  const trade = { symbol: "ETHUSDT", side: "BUY", quantity: "1000" };
  const key = fillKey("global:42161:0xabc", trade);
  recordLocalFill(key);
  assert.equal(consumeLocalFill(fillKey("global:42161:0xdef", trade)), false);
  assert.equal(consumeLocalFill(fillKey("global:42161:0xabc", { ...trade, side: "SELL" })), false);
  assert.equal(consumeLocalFill(key), true);
  assert.equal(consumeLocalFill(key), false);
});
