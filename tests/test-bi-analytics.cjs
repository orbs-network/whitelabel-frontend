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
    "@/lib/spot/partners": load("lib/spot/partners.ts", {}), "@/lib/url-state": {},
    "./use-spot-partners": { useSpotPartners: () => ({ data }) },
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
    "@/lib/spot/partners": load("lib/spot/partners.ts", {}),
    "./use-spot-partners": { useSpotPartners: () => ({ data: [{ chainId: 56, name: "launch" }] }) },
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

test("Spot selector accepts newly published partners and respects their networks", () => {
  const { parseSpotPartners, parseSpotPartner, getPartnerChains } = load("lib/spot/partners.ts", {});
  const data = parseSpotPartners({
    "*": { dex: { launch: {}, new_partner: {} } },
    56: { dex: { aether: {} } },
    137: { dex: {} },
  });
  assert.equal(parseSpotPartner("aether", "launch", data), "aether");
  assert.equal(parseSpotPartner("new_partner", "launch", data), "new_partner");
  assert.equal(parseSpotPartner("unlisted", "launch", data), "launch");
  assert.deepEqual(getPartnerChains([{ id: 56 }, { id: 137 }], data, "aether"), [{ id: 56 }]);
});

test("whitelabel startup reports independent registrations and only public fields", async t => {
  const original = process.env;
  const previousWindow = global.window;
  t.after(() => {
    process.env = original;
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  });
  const endpoint = "https://bi.orbs.network/putes/whitelabel-ui";
  process.env = { VITE_SPOT_DEX_ID: "Case星", VITE_PERPS_DEX_ID: "test-x" };
  global.window = { location: new URL("https://dex.example/swap?readonly=private#private") };
  const products = load("lib/products.ts", {});
  const { trackWhitelabelLoad } = load("lib/whitelabel-analytics.ts", {
    "@/features/perps/config/apiEndpoints": load("features/perps/config/apiEndpoints.ts", {}),
    "@/features/perps/config/partners/identity": load("features/perps/config/partners/identity.ts", {}),
    "@/features/perps/config/partners/environment": load("features/perps/config/partners/environment.ts", {}),
    "./developer-routes": load("lib/developer-routes.ts", {}),
    "./partners/spot": load("lib/partners/spot.ts", {}),
    "./products": products,
    "./whitelabel-approval": load("lib/whitelabel-approval.ts", {
      "@/features/perps/config/apiEndpoints": load("features/perps/config/apiEndpoints.ts", {}),
    }),
    "./spot/api": load("lib/spot/api.ts", {}),
  });
  const events = [];
  const reads = [];
  let spot = Response.json({ feeBps: 0, creator: "private" });
  let perps = { valid: true, code: "TEST-X", partnerId: "global", creatorAddress: "private" };
  t.mock.method(global, "fetch", async (url, options) => {
    if (url === endpoint) {
      events.push(options);
      return new Response();
    }
    reads.push(url);
    if (url.includes("/platforms/")) return spot;
    return Response.json(perps);
  });
  const run = () => trackWhitelabelLoad({ id: "myApp", brand: { name: "Test", logoSrc: "private" } }, false);
  await run();
  assert.equal(events.length, 1);
  assert.equal(events[0].method, "POST");
  assert.equal(events[0].credentials, "omit");
  assert.equal(events[0].referrerPolicy, "no-referrer");
  assert.doesNotMatch(events[0].body, /private/);
  const event = JSON.parse(events[0].body);
  assert.equal(event.eventName, "whitelabel.loaded");
  assert.equal(event.appId, "myApp");
  assert.equal(event.initialProduct, "spot");
  assert.equal(event.spotDexId, "Case星");
  assert.equal(event.perpsDexId, "TEST-X");
  assert.equal(event.spotFeeBps, 0);
  assert.equal(event.spotIdActive, true);
  assert.equal(event.perpsIdActive, true);
  assert.ok(reads[0].endsWith("/platforms/" + encodeURIComponent("Case星")));
  assert.ok(reads[1].endsWith("/referrals/check/TEST-X?partnerId=global"));

  spot = new Response(null, { status: 404 });
  perps = { valid: false };
  await run();
  assert.equal(JSON.parse(events[1].body).spotIdActive, false);
  assert.equal(JSON.parse(events[1].body).perpsIdActive, false);

  spot = Response.json({ feeBps: "invalid" });
  perps = { valid: true, code: "OTHER" };
  await run();
  const unknown = JSON.parse(events[2].body);
  assert.equal(unknown.spotStatus, "unknown");
  assert.equal(unknown.perpsStatus, "unknown");
  assert.ok(!("spotIdActive" in unknown || "perpsIdActive" in unknown));

  products.spotEnabled = false;
  delete process.env.VITE_PERPS_DEX_ID;
  await run();
  assert.equal(JSON.parse(events[3].body).spotStatus, "disabled");
  assert.equal(JSON.parse(events[3].body).perpsStatus, "unconfigured");
  global.window.location.pathname = "/dev";
  await run();
  global.window.location.pathname = "/";
  global.window.location.search = "?debug=true";
  await run();
  assert.equal(events.length, 4);
  assert.equal(reads.length, 6);
});

test("Spot branding requires the exact approved platform, independent of its fee", async t => {
  const { getSpotPlatformStatus } = load("lib/whitelabel-approval.ts", {
    "@/features/perps/config/apiEndpoints": load("features/perps/config/apiEndpoints.ts", {}),
  });
  let data = { partner_id: "Case星", feeBps: 0 };
  const read = t.mock.method(global, "fetch", async () => Response.json(data));
  const lookup = () => getSpotPlatformStatus("Case星");
  const [a, b] = await Promise.all([lookup(), lookup()]);
  assert.equal(read.mock.callCount(), 1);
  assert.equal(a.approved, true);
  assert.equal(b.feeBps, 0);
  for (data of [{ feeBps: 10 }, { partner_id: "case星" }, { partner_id: "Case星", uuid: "other" }, null]) {
    assert.equal((await lookup()).approved, false);
  }
  data = { partner_id: "Case星", uuid: "Case星" };
  assert.equal((await lookup()).approved, true);
});

test("Perps branding requires a successful direct CORS read even during development", async t => {
  const api = load("features/perps/config/apiEndpoints.ts", {});
  const { isPerpsOriginAllowed } = load("lib/whitelabel-approval.ts", {
    "@/features/perps/config/apiEndpoints": api,
  });
  let response;
  t.mock.method(global, "fetch", async (url, options) => {
    assert.equal(url, api.PUBLIC_API_URL + "/health");
    assert.equal(options.mode, "cors");
    assert.equal(options.credentials, "omit");
    return response;
  });
  response = { type: "basic", ok: true };
  assert.equal(await isPerpsOriginAllowed(), false);
  response = { type: "cors", ok: false };
  assert.equal(await isPerpsOriginAllowed(), false);
  response = { type: "cors", ok: true };
  assert.equal(await isPerpsOriginAllowed(), true);
});
