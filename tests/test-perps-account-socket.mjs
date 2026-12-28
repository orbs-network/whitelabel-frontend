import assert from "node:assert/strict";
import test from "node:test";
import { subscribeAccount } from "../features/perps/lib/accountSocket.ts";

function setup(t, sign = async timestamp => "signed-" + timestamp) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  const sockets = [];
  const events = [];
  const original = globalThis.WebSocket;
  globalThis.WebSocket = class {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor(url) {
      this.url = url;
      sockets.push(this);
    }
    send(data) { this.sent.push(JSON.parse(data)); }
    receive(data) { this.onmessage({ data: JSON.stringify(data) }); }
    close() { this.readyState = 3; this.onclose(); }
  };
  t.after(() => { globalThis.WebSocket = original; });
  const stop = subscribeAccount({
    user: "0xAb", partnerId: "global", chainId: 42161, partnerChainKey: "global:42161",
    sign, onEvent: type => events.push(type),
  });
  t.after(stop);
  return { sockets, events, stop };
}

test("account subscription signs the partner scope and ignores unrelated updates", async t => {
  const { sockets: [socket], events } = setup(t);
  await socket.onopen();
  assert.equal(socket.url, "wss://perps-api.orbs.network/ws");
  assert.deepEqual(socket.sent, [{
    type: "SUBSCRIBE", channels: ["orders", "positions", "fills"],
    partnerId: "global", partnerChainKey: "global:42161", chainId: "42161",
    user: "0xAb", timestamp: 1000, signature: "signed-1000",
  }]);
  socket.receive({ type: "SUBSCRIBED", user: "0xab" });
  socket.receive({ type: "FILL", partnerChainKey: "other:42161" });
  socket.receive({ type: "FILL", data: { user: "0xcd" } });
  socket.onmessage({ data: "bad json" });
  for (const type of ["ORDER_UPDATE", "POSITION_UPDATE", "FILL"]) socket.receive({ type, data: { user: "0xab" } });
  assert.deepEqual(events, ["SUBSCRIBED", "ORDER_UPDATE", "POSITION_UPDATE", "FILL"]);
  t.mock.timers.tick(16000);
  assert.equal(socket.readyState, 1);
});

test("socket backs off, signs again and stops reconnecting on logout", async t => {
  const { sockets, stop } = setup(t);
  await sockets[0].onopen();
  sockets[0].close();
  t.mock.timers.tick(2999);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1);
  await sockets[1].onopen();
  assert.equal(sockets[1].sent[0].signature, "signed-4000");
  sockets[1].receive({ type: "ERROR" });
  t.mock.timers.tick(5999);
  assert.equal(sockets.length, 2);
  stop();
  t.mock.timers.tick(60000);
  assert.equal(sockets.length, 2);
});

test("changing session while signing discards the old signature and events", async t => {
  const { sockets: [socket], stop, events } = setup(t);
  const opening = socket.onopen();
  stop();
  await opening;
  socket.receive({ type: "FILL" });
  assert.deepEqual(socket.sent, []);
  assert.deepEqual(events, []);
});
