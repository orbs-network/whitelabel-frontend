/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const { QueryClient } = require("@tanstack/react-query");

function load(file, mocks) {
  const path = `${process.cwd()}/${file}`;
  const mod = new Module(path, module);
  mod.filename = path;
  mod.paths = module.paths;
  const native = mod.require.bind(mod);
  mod.require = name => mocks[name] ?? native(name);
  mod._compile(ts.transpileModule(fs.readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, path);
  return mod.exports;
}

test("SDK clients with different analytics policies never share cached instances", async () => {
  const created = [];
  const { spotClientQueryOptions } = load("lib/spot/queries.ts", {
    "@orbs-network/spot-ui": { createClient: async (_partner, _chain, options) => { created.push(options.disableAnalytics); return options; } },
    "../partners/spot": { getSpotPlatform: () => undefined },
    "./api": { DEFAULT_SPOT_API_URL: "https://example.test" }, "./order-tokens": {}, "./order-status": {},
  });
  for (const first of [true, false]) {
    const client = new QueryClient();
    const a = await client.fetchQuery(spotClientQueryOptions("external", 56, first));
    const b = await client.fetchQuery(spotClientQueryOptions("external", 56, !first));
    assert.equal(a.disableAnalytics, first);
    assert.equal(b.disableAnalytics, !first);
    assert.notEqual(a, b);
  }
  assert.deepEqual(created, [true, false, false, true]);
});

test("Quick startup shares SDK configuration and skips the fallback chain while reconnecting", async t => {
  const sdk = await import("@orbs-network/spot-ui");
  const internal = await import("@orbs-network/spot-ui/internal");
  const requests = [];
  t.mock.method(globalThis, "fetch", async url => {
    const request = new URL(url);
    requests.push(request);
    if (request.pathname.endsWith("/config.json")) {
      return Response.json({ "*": { feeBps: 25 }, 137: { dex: { quick: {} } } });
    }
    const contract = "0x" + "3".repeat(40);
    return Response.json({
      domain: { chainId: 137, verifyingContract: contract }, primaryType: "Order", types: {},
      order: { spender: contract, permitted: {}, witness: { chainid: 137, exchange: { adapter: contract }, input: {}, output: {} } },
    });
  });
  const query = { useQuery: options => options };
  const { useSpotPartners } = load("lib/hooks/use-spot-partners.ts", {
    "@tanstack/react-query": query, "@orbs-network/spot-ui/internal": internal,
    "@/lib/spot/partners": load("lib/spot/partners.ts", {
      "@orbs-network/spot-ui": sdk, "@/lib/partners/spot": { getActiveSpotPartner: () => "quick" },
    }),
  });
  const queries = load("lib/spot/queries.ts", {
    "@orbs-network/spot-ui": sdk, "../partners/spot": { getSpotPlatform: () => undefined },
    "./api": {}, "./order-tokens": {}, "./order-status": {},
  });
  let restoring = true;
  const { useSpotSwapClient } = load("lib/hooks/use-spot-swap-client.ts", {
    "@tanstack/react-query": query, "@/lib/spot/queries": queries,
    wagmi: { useConnection: () => ({ isReconnecting: restoring }) },
    "./use-data-chain-id": { useDataChainId: () => restoring ? 56 : 137 },
    "./use-spot-partner-chains": { useSpotPartnerChains: () => ({ partner: "quick", chains: [{ id: 56 }, { id: 137 }] }) },
    "./use-developer-mode": { useDeveloperMode: () => ({ isDeveloperPlayground: true }) },
    "./use-spot-api-url": { useSpotApiUrl: () => "https://order-sink-v2.orbs.network" },
  });
  const cache = new QueryClient();
  const partners = useSpotPartners();
  assert.deepEqual(partners.select(await cache.fetchQuery(partners)), [{ name: "quick", chainId: 137 }]);
  assert.equal(useSpotSwapClient().enabled, false);
  restoring = false;
  assert.equal(useSpotSwapClient().enabled, true);
  await Promise.all([cache.fetchQuery(useSpotSwapClient()), cache.fetchQuery(useSpotSwapClient())]);
  assert.equal(requests.length, 2);
  assert.ok(requests[0].pathname.endsWith("/config.json"));
  assert.equal(requests[1].pathname, "/config");
  assert.equal(requests[1].searchParams.get("partner"), "quick");
  assert.equal(requests[1].searchParams.get("chain"), "137");
  cache.clear();
});

test("a platform selects launch even with a different partner configured", t => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = { ...original, VITE_SPOT_PARTNER: "quick", VITE_SPOT_DEX_ID: " denisDex1 " };
  const { getActiveSpotPartner, getSpotPlatform } = load("lib/partners/spot.ts", {});
  assert.equal(getActiveSpotPartner(), "launch");
  assert.equal(getSpotPlatform(getActiveSpotPartner()), "denisDex1");
  assert.equal(getSpotPlatform("quick"), undefined);
  process.env.VITE_SPOT_DEX_ID = "   ";
  assert.equal(getActiveSpotPartner(), "quick");
  assert.equal(getSpotPlatform("launch"), undefined);
  delete process.env.VITE_SPOT_DEX_ID;
  assert.equal(getActiveSpotPartner(), "quick");
  delete process.env.VITE_SPOT_PARTNER;
  assert.equal(getActiveSpotPartner(), "launch");
});

test("the page's Thena configuration excludes launch-only networks and uses Thena on BNB Chain", async t => {
  const originalDocument = global.document;
  const dataset = { spotPartner: "thena" };
  global.document = { documentElement: { dataset } };
  t.after(() => {
    if (originalDocument === undefined) delete global.document;
    else global.document = originalDocument;
  });

  const config = load("lib/partners/spot.ts", {});
  const { useSpotPartner } = load("lib/hooks/use-spot-partner.ts", {
    "@/lib/partners/spot": config,
    "@/lib/spot/api": load("lib/spot/api.ts", {}),
    "@/lib/spot/partners": {}, "@/lib/url-state": {},
    "@/lib/navigation": { usePathname: () => "/", useSearchParams: () => new URLSearchParams() },
    react: { useCallback: fn => fn },
  });
  const partners = load("lib/spot/partners.ts", { "@/lib/partners/spot": config });
  const data = partners.parseSpotPartners({
    "*": { dex: { launch: {} } }, 56: { dex: { thena: {} } }, 4663: { dex: {} },
  });
  const chains = load("lib/hooks/use-spot-partner-chains.ts", {
    react: { useMemo: fn => fn() },
    "@/lib/consts": { SPOT_CHAINS: [{ id: 4663 }, { id: 56 }] },
    "@/lib/spot/partners": partners, "./use-spot-partner": { useSpotPartner },
    "./use-spot-partners": { useSpotPartners: () => ({ data }) },
  });
  const queries = load("lib/spot/queries.ts", {
    "@orbs-network/spot-ui": { createClient: (partner, chainId, options) => ({ partner, chainId, platform: options.platform }) },
    "../partners/spot": config, "./api": {}, "./order-tokens": {}, "./order-status": {},
  });
  const { useSpotSwapClient } = load("lib/hooks/use-spot-swap-client.ts", {
    "@tanstack/react-query": { useQuery: options => options }, "@/lib/spot/queries": queries,
    wagmi: { useConnection: () => ({}) }, "./use-data-chain-id": { useDataChainId: () => 4663 },
    "./use-spot-partner-chains": chains, "./use-developer-mode": { useDeveloperMode: () => ({}) },
    "./use-spot-api-url": { useSpotApiUrl: () => "https://example.test" },
  });
  assert.equal(useSpotSwapClient().enabled, false);
  const bnb = useSpotSwapClient(true, 56);
  assert.equal(bnb.enabled, true);
  assert.deepEqual(await bnb.queryFn(), { partner: "thena", chainId: 56, platform: undefined });

  dataset.spotPlatform = "denisDex1";
  assert.equal(useSpotSwapClient().enabled, true);
  assert.deepEqual(await useSpotSwapClient().queryFn(), { partner: "launch", chainId: 4663, platform: "denisDex1" });
});

test("Launch overrides require explicit debug mode and stay scoped to the original query", async t => {
  const previousWindow = global.window;
  const env = process.env;
  process.env = { ...env, VITE_SPOT_DEX_ID: "configured", VITE_DEVELOPER_TOOLS: "true" };
  global.window = { location: { search: "?debug=true&platformId=demo1" } };
  t.after(() => {
    process.env = env;
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  });
  const config = load("lib/partners/spot.ts", {});
  const { spotClientQueryOptions, spotOrdersQueryOptions } = load("lib/spot/queries.ts", {
    "@orbs-network/spot-ui": { createClient: (_, __, options) => options },
    "../partners/spot": config, "./api": {}, "./order-tokens": {}, "./order-status": {},
  });
  const client = spotClientQueryOptions("launch", 56);
  const orders = spotOrdersQueryOptions("launch", "wallet");
  assert.equal(config.getSpotPlatform("quick"), undefined);
  global.window.location.search = "?debug=true&platformId=demo2";
  assert.equal((await client.queryFn()).platform, "demo1");
  assert.notDeepEqual(client.queryKey, spotClientQueryOptions("launch", 56).queryKey);
  assert.notDeepEqual(orders.queryKey, spotOrdersQueryOptions("launch", "wallet").queryKey);
  for (const search of ["?api=dev&platformId=x", "?debug=true&platformId=bad%20id", "?platformId=x"]) {
    global.window.location.search = search;
    assert.equal(config.getSpotPlatform("launch"), "configured");
  }
  process.env.VITE_DEVELOPER_TOOLS = "false";
  global.window.location.search = "?debug=true&platformId=demo1";
  assert.equal(config.getSpotPlatform("launch"), "configured");
});

test("an external deployment can use Launch and a platform ID in debug mode", t => {
  const previousWindow = global.window;
  const env = process.env;
  process.env = { ...env, VITE_SPOT_PARTNER: "external", VITE_SPOT_DEX_ID: "", VITE_DEVELOPER_TOOLS: "true" };
  global.window = { location: { search: "?debug=true&partner=launch&platformId=demo1" } };
  t.after(() => {
    process.env = env;
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  });
  const config = load("lib/partners/spot.ts", {});
  const { useSpotPartner } = load("lib/hooks/use-spot-partner.ts", {
    "@/lib/partners/spot": config,
    "@/lib/spot/api": load("lib/spot/api.ts", {}),
    "@/lib/spot/partners": load("lib/spot/partners.ts", { "@/lib/partners/spot": config }),
    "@/lib/url-state": {},
    "@/lib/navigation": { usePathname: () => "/", useSearchParams: () => new URLSearchParams(window.location.search) },
    react: { useCallback: fn => fn },
  });
  assert.equal(useSpotPartner().partner, "launch");
  assert.equal(useSpotPartner().platform, "demo1");
  window.location.search = "?partner=launch&platformId=demo1";
  assert.equal(useSpotPartner().partner, "external");
  assert.equal(useSpotPartner().platform, undefined);
});
