/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const { createPublicClient, custom } = require("viem");
const { bsc } = require("viem/chains");

function load(file, mocks = {}) {
  const path = `${process.cwd()}/${file}`;
  const mod = new Module(path, module);
  mod.filename = path;
  mod.paths = module.paths;
  const native = mod.require.bind(mod);
  mod.require = name => mocks[name] ?? native(name);
  mod._compile(ts.transpileModule(fs.readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText, path);
  return mod.exports;
}
const rateErrors = load("lib/rpc-rate-limit-error.ts");
const utils = { getTokenKey: token => token.toLowerCase(), isNativeAddress: token => /^0x0{40}$/i.test(token), uniqueTokenAddresses: tokens => tokens };
const { readBalances } = load("lib/read-balances.ts", { "./rpc-rate-limit-error": rateErrors, "./balance-config": { MAX_BALANCE_TOKENS: 80 }, "./utils": utils });
const account = "0x0000000000000000000000000000000000000001";
const token = "0x0000000000000000000000000000000000000002";

test("a rate-limited multicall propagates a 429 instead of an empty success", async () => {
  const client = createPublicClient({ chain: bsc, transport: custom({ request: async () => { throw Object.assign(new Error("rate limited"), { status: 429 }); } }, { retryCount: 0 }) });
  await assert.rejects(readBalances(client, account, [token]), error => error instanceof rateErrors.RpcRateLimitError);
});

test("an individual contract failure remains an unavailable balance", async () => {
  const client = { multicall: async () => [{ status: "failure", error: new Error("token reverted") }], getBalance: async () => 0n };
  assert.deepEqual(await readBalances(client, account, [token]), {});
});

test("browser RPC configuration accepts HTTP endpoints and rejects credentials or invalid chains", () => {
  const { getRpcGateway, getRpcUrls } = load("lib/rpc-config.ts");
  assert.equal(getRpcUrls(""), undefined);
  assert.equal(getRpcGateway("https://example.org/rpc"), "https://example.org/rpc");
  assert.deepEqual(getRpcUrls('{"56":"https://example.org"}'), { 56: "https://example.org" });
  for (const url of ["https://user:secret@example.org", "file:///tmp", "invalid"]) {
    assert.throws(() => getRpcGateway(url));
    assert.throws(() => getRpcUrls(JSON.stringify({ 1: url })));
  }
  assert.throws(() => getRpcUrls('{"0":"https://example.org"}'));
});

test("browser receipt reads wait for two confirmations", async () => {
  const receipt = { blockNumber: 101n, status: "success" };
  let head = 101n;
  const client = { getTransactionReceipt: async () => receipt, getBlockNumber: async () => head };
  const { getTxReceipt } = load("lib/get-tx-receipt.ts", { "./get-public-client": { getPublicClient: () => client } });
  assert.equal(await getTxReceipt(56, "0x123"), undefined);
  head++;
  assert.equal(await getTxReceipt(56, "0x123"), receipt);
});

test("an explicit chain endpoint wins over the gateway, which receives the fork and chain IDs", async () => {
  const calls = [];
  const { browserRpcTransport } = load("lib/browser-rpc.ts", {
    "./rpc-config": {
      getRpcUrls: () => ({ 56: "https://bsc.example" }),
      getRpcGateway: () => "https://gateway.example/rpc?version=1",
    },
    "./partners/config": { getAppId: () => "fork" },
    viem: {
      custom: transport => transport,
      http: url => ({ chain }) => ({ request: async ({ method }) => {
        calls.push([url, method]);
        return "0x" + chain.id.toString(16);
      } }),
    },
  });
  await browserRpcTransport(bsc).request({ method: "eth_blockNumber" });
  await browserRpcTransport({ id: 1 }).request({ method: "eth_blockNumber" });
  assert.deepEqual(calls, [
    ["https://bsc.example", "eth_chainId"],
    ["https://bsc.example", "eth_blockNumber"],
    ["https://gateway.example/rpc?version=1&chainId=1&appId=fork", "eth_chainId"],
    ["https://gateway.example/rpc?version=1&chainId=1&appId=fork", "eth_blockNumber"],
  ]);
});

test("Spot dev RPC follows each request chain and never overrides Perps or production", async t => {
  const previousWindow = global.window;
  const previousEnv = process.env.NODE_ENV;
  t.after(() => {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  });
  process.env.NODE_ENV = "development";
  const rpc = "https://rpcman.orbs.network/rpc?chainId=43114&appId=twap-ui&key=test%2Bonly";
  const location = { pathname: "/swap", search: "?" + new URLSearchParams({ rpcUrl: rpc }) };
  global.window = { location, localStorage: { getItem: key => key === "rpcUrl" ? "http://localhost:8545/" : null } };
  const calls = [];
  const { browserRpcTransport } = load("lib/browser-rpc.ts", {
    "./rpc-config": { ...load("lib/rpc-config.ts"), getRpcUrls: () => undefined, getRpcGateway: () => undefined },
    "./partners/config": {},
    viem: {
      custom: transport => transport,
      http: url => ({ chain }) => ({ request: async ({ method }) => {
        if (method !== "eth_chainId") calls.push(url);
        return "0x" + chain.id.toString(16);
      } }),
    },
  });
  const read = transport => transport.request({ method: "eth_blockNumber" });
  const client = browserRpcTransport(bsc);
  await read(client);
  await read(browserRpcTransport({ ...bsc, id: 42161 }));
  location.search = "";
  await read(client);
  location.pathname = "/trade/ETH";
  await read(client);
  location.pathname = "/orders";
  location.search = "?rpc=javascript:invalid";
  await read(client);
  location.search = "";
  process.env.NODE_ENV = "production";
  await read(client);
  assert.deepEqual(calls, [
    rpc.replace("43114", "56"), rpc.replace("43114", "42161"), "http://localhost:8545/",
    bsc.rpcUrls.default.http[0], bsc.rpcUrls.default.http[0], bsc.rpcUrls.default.http[0],
  ]);
});
