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

test("a returning Portal launch keeps its deployment ID while the builder and independent product IDs change", async t => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = { APP_NAME: "Example", APP_ID: "exampleApp", VITE_SPOT_DEX_ID: "example1", VITE_SPOT_PARTNER: "launch", VITE_DEVELOPER_TOOLS: "false" };
  const getAppConfig = loadConfig();
  const { resolvePublicEnvironment } = load("features/perps/config/partners/environment.ts", {});
  const identity = load("lib/partners/spot.ts", {});
  const api = load("lib/spot/api.ts", {});
  assert.equal(api.getSpotApiUrl(new URLSearchParams("debug=true&api=dev")), api.DEFAULT_SPOT_API_URL);
  const history = [];
  const { spotClientQueryOptions, spotOrdersQueryOptions } = load("lib/spot/queries.ts", {
    "../partners/spot": identity, "./api": api, "./order-status": load("lib/spot/order-status.ts", {}),
    "./order-tokens": { getOrderTokens: () => [], orderTokensQueryOptions: () => ({ queryKey: ["tokens"], queryFn: () => [] }), withOrderTokens: orders => orders },
    "@orbs-network/spot-ui": {
      createClient: (partner, chainId, { platform }) => ({ partner, chainId, platform }),
      getOrders: async ({ exchange, platform }) => { history.push({ exchange, platform }); return []; },
    },
  });
  const cache = new QueryClient();
  t.after(() => cache.clear());
  for (const [id, name] of [["example1", "   "], ["exampleDex2", "Étoile & 星  Labs"]]) {
    process.env.VITE_SPOT_DEX_ID = id;
    process.env.VITE_PERPS_DEX_ID = "perps-" + id;
    assert.equal(resolvePublicEnvironment(process.env).affiliateId, "PERPS-" + id.toUpperCase());
    process.env.VITE_BUILDER_NAME = name;
    const app = getAppConfig();
    assert.equal(app.id, "exampleApp");
    assert.equal(app.brand.builderName, name.trim() || undefined);
    const partner = identity.getActiveSpotPartner();
    assert.deepEqual(await cache.fetchQuery(spotClientQueryOptions(partner, 56)), { partner: "launch", chainId: 56, platform: id });
    await cache.fetchQuery(spotOrdersQueryOptions(partner, "0x0000000000000000000000000000000000000001", cache));
    assert.deepEqual(history.at(-1), { exchange: "launch", platform: id });
  }
});

function loadConfig() {
  return load("lib/partners/config.ts", {
    "./orbs": load("lib/partners/orbs.ts", { "./orbs-colors": load("lib/partners/orbs-colors.ts", {}) }),
    "./palette": load("lib/partners/palette.ts", {}),
  }).getAppConfig;
}

test("Spot and Perps inherit shared styles and can customize either mode independently", () => {
  const { getProductStyles, getThemeStyles } = load("lib/partners/themes.ts", { "./styles": {} });
  const { spotTheme } = load("lib/partners/spot-theme.ts", {});
  const { perpsTheme } = load("lib/partners/perps-theme.ts", {});
  const shared = loadConfig()().styles;
  for (const [theme, other] of [[spotTheme, perpsTheme], [perpsTheme, spotTheme]]) {
    const before = getProductStyles(shared, other);
    const original = getProductStyles(shared, theme);
    const custom = getProductStyles(shared, { ...theme, dark: { colors: { primary: "#ac3399" } } });
    assert.deepEqual(getThemeStyles(custom, "light").colors, getThemeStyles(original, "light").colors);
    const dark = getThemeStyles(original, "dark");
    assert.deepEqual(getThemeStyles(custom, "dark").colors, { ...dark.colors, primary: "#ac3399" });
    assert.deepEqual(getProductStyles(shared, other), before);
  }
});

test("Vite settings keep product IDs independent and support legacy deployments", () => {
  const { publicSettings } = load("scripts/public-env.ts", {});
  const { resolvePublicEnvironment } = load("features/perps/config/partners/environment.ts", {});
  const legacy = {
    NEXT_DEX_ID: "LegacyDex", APP_BUILDER_NAME: "Original", NEXT_PUBLIC_PROJECT_ID: "wallet",
    NEXT_PUBLIC_ENABLE_SPOT: "false", NEXT_PUBLIC_ENABLE_PERPS: "true", VITE_PRIVATE_VALUE: "ignored",
  };
  const original = publicSettings(legacy);
  assert.equal(original.VITE_SPOT_DEX_ID, "LegacyDex");
  assert.deepEqual(resolvePublicEnvironment(original), {
    affiliateId: "LEGACYDEX", builderName: "Original", walletConnectProjectId: "wallet",
  });
  assert.equal(original.VITE_ENABLE_SPOT, "false");
  assert.equal(original.VITE_ENABLE_PERPS, "true");
  assert.ok(!("VITE_PRIVATE_VALUE" in original));

  const custom = publicSettings({
    ...legacy, VITE_SPOT_DEX_ID: "Spot星", VITE_PERPS_DEX_ID: "perps-42",
    VITE_BUILDER_NAME: "New", VITE_WALLETCONNECT_PROJECT_ID: "project", VITE_ENABLE_SPOT: "true",
  });
  assert.equal(custom.VITE_ENABLE_SPOT, "true");
  assert.equal(custom.VITE_SPOT_DEX_ID, "Spot星");
  assert.deepEqual(resolvePublicEnvironment(custom), {
    affiliateId: "PERPS-42", builderName: "New", walletConnectProjectId: "project",
  });
  assert.equal(publicSettings({ ...legacy, VITE_SPOT_DEX_ID: "" }).VITE_SPOT_DEX_ID, "");
  assert.equal(publicSettings({ ...legacy, VITE_PERPS_DEX_ID: "" }).VITE_PERPS_DEX_ID, "");
  assert.equal(publicSettings({ VITE_SPOT_DEX_ID: "SpotOnly" }).VITE_PERPS_DEX_ID, "");
  assert.equal(publicSettings({ VITE_PERPS_DEX_ID: "PerpsOnly" }).VITE_SPOT_DEX_ID, "");
  assert.throws(() => resolvePublicEnvironment({ VITE_PERPS_DEX_ID: "invalid id" }), /VITE_PERPS_DEX_ID/);
});

test("developer tools require explicit opt-in outside the local dev server", () => {
  const { publicSettings } = load("scripts/public-env.ts", {});
  assert.equal(publicSettings({}).VITE_DEVELOPER_TOOLS, "false");
  assert.equal(publicSettings({}, true).VITE_DEVELOPER_TOOLS, "true");
  assert.equal(publicSettings({ VITE_DEVELOPER_TOOLS: "false" }, true).VITE_DEVELOPER_TOOLS, "false");
  assert.equal(publicSettings({ VITE_DEVELOPER_TOOLS: "true" }).VITE_DEVELOPER_TOOLS, "true");
  assert.equal(publicSettings({ NEXT_PUBLIC_DEVELOPER_TOOLS: "true" }).VITE_DEVELOPER_TOOLS, "true");
  for (const value of ["", "0", "False", "typo"]) {
    assert.equal(publicSettings({ NEXT_PUBLIC_DEVELOPER_TOOLS: "true", VITE_DEVELOPER_TOOLS: value }).VITE_DEVELOPER_TOOLS, "false");
  }
});

test("Enable Trading checks the latest wallet referral and never replaces an existing link", async t => {
  const cache = new QueryClient();
  t.after(() => cache.clear());
  const address = "0x" + "ab".repeat(20);
  const store = load("features/perps/stores/affiliateGateStore.ts", {}).useAffiliateGateStore;
  let creator;
  let summary = {};
  let reads = 0;
  let network = "global:42161";
  const mocks = {
    "../config/constants": { resolveCurrentPartnerChainKey: () => network },
    "@/features/perps/config/partners": { partner: { id: "global" }, publicEnvironment: { affiliateId: "DEX" } },
    "@/features/perps/hooks/useActiveAddress": {},
    "@/features/perps/hooks/useAffiliateCodeStatus": { verifyAffiliateCode: async () => creator },
    "@/features/perps/stores/affiliateGateStore": { useAffiliateGateStore: store },
    "../lib/referralOwner": load("features/perps/lib/referralOwner.ts", {}),
    "@/features/perps/api/referrals": {
      normalizeReferralCode: code => code?.trim().toUpperCase() ?? "",
      getUserReferralSummary: async () => {
        reads++;
        if (!summary) throw new Error("offline");
        return summary;
      },
    },
  };
  const gate = load("features/perps/hooks/useAffiliateGate.ts", mocks);
  const check = (code = "DEX") => gate.verifyAffiliateReferral(cache, address, code);
  await check("");
  creator = address;
  await check();
  assert.equal(reads, 0);
  creator = undefined;
  for (summary of [{ createdCode: { code: "DEX" } }, { linkedCode: { code: "DEX" } }, { linkedCode: { code: "OTHER" } }]) {
    await check();
    assert.equal(store.getState().requestedFor, null);
  }
  await gate.verifyAffiliateReferral(cache, address, "DEX", "login");
  assert.equal(reads, 3);
  summary = {};
  network = "global:56";
  await assert.rejects(gate.verifyAffiliateReferral(cache, address, "DEX", "login"), /Link your referral code/);
  store.getState().dismiss();
  network = "global:42161";
  await assert.rejects(check(), /Link your referral code/);
  assert.equal(store.getState().requestedFor, address);
  let resumed = false;
  assert.equal(store.getState().continuation, null);
  store.getState().request(address, () => { resumed = true; });
  store.getState().dismiss();
  assert.equal(resumed, false);
  summary = null;
  await assert.rejects(check(), /Unable to verify/);
  assert.equal(store.getState().requestedFor, address);
});

test("the referral signature is required only while the trader remains unlinked", async t => {
  const cache = new QueryClient();
  t.after(() => cache.clear());
  const address = "0x" + "ab".repeat(20);
  const chainId = 42161;
  let summary = { linkedCode: { code: "OTHER" } };
  const calls = [];
  let reject = true;
  const publicEnvironment = { affiliateId: "" };
  let lookup = { isFetching: true, isSuccess: false };
  const { useTermsReferral } = load("features/perps/hooks/useTermsReferral.ts", {
    "@tanstack/react-query": {
      useQueryClient: () => cache,
      useQuery: () => lookup,
    },
    wagmi: { useConfig: () => ({}) },
    "wagmi/actions": {
      getAccount: () => ({ isConnected: true, address, chainId }),
      signTypedData: async () => {
        calls.push("sign");
        if (reject) throw new Error("Rejected");
        return "mock-signature";
      },
    },
    "@/features/perps/api/referrals": {
      normalizeReferralCode: code => code ?? "",
      linkReferralCode: async ({ user, code, signature }) => {
        assert.equal(user, address);
        assert.equal(code, "DEX");
        assert.equal(signature, "mock-signature");
        calls.push("link");
        return { linkedAt: 1, referrerAddress: "creator" };
      },
    },
    "@/features/perps/config/partners": { partner: { id: "global" }, publicEnvironment },
    "@/features/perps/lib/walletDisconnect": { getWalletConnectionVersion: () => 1 },
    "@/features/perps/utils/signing": { buildLinkReferralCodeTypedData: () => ({}) },
    "../lib/referralOwner": load("features/perps/lib/referralOwner.ts", {}),
    "./useAffiliateCodeStatus": { useAffiliateCodeStatus: () => ({}), verifyAffiliateCode: async () => undefined },
    "./useAffiliateGate": { referralSummaryQuery: () => ({ queryKey: ["summary"], queryFn: async () => summary }) },
  });
  assert.equal(useTermsReferral(address).status, "none");
  publicEnvironment.affiliateId = "DEX";
  assert.equal(useTermsReferral(address).status, "loading");
  // A background check before signing must keep the resolved form visible.
  lookup = { isFetching: true, isSuccess: true, data: {} };
  const referral = useTermsReferral(address);
  const submit = () => referral.signAndLink(chainId, () => true);
  assert.equal(referral.status, "unlinked");
  assert.equal(await submit(), "linked");
  assert.deepEqual(calls, []);
  summary = {};
  await assert.rejects(submit(), /Rejected/);
  assert.deepEqual(calls, ["sign"]);
  reject = false;
  assert.equal(await submit(), "newly-linked");
  assert.deepEqual(calls, ["sign", "sign", "link"]);
  assert.equal(cache.getQueryData(["summary"]).linkedCode.code, "DEX");
});

test("a referral outage blocks opening orders but allows close and reduce-only orders through to validation", async () => {
  let checks = 0;
  let multiVenue = false;
  const { useSubmitOrder } = load("features/perps/hooks/mutations/useSubmitOrder.ts", {
    "../useMarkets": { useMarkets: () => ({ data: [] }) },
    "../../lib/symbolAdjustment": { getMarketAdjustment: () => undefined },
    "../../config/constants": {},
    "./reconcileOrder": {},
    "../useCurrentPartnerChain": { useCurrentPartnerChainKey: () => "global:42161" },
    "../../stores/orderOperationsStore": {},
    "../../lib/accountPolling": {},
    "../../api/orders": {},
    "../useAffiliateGate": { useAffiliateGate: () => async () => {
      checks++;
      throw new Error("Referral required");
    } },
    "../useMultiVenueCapabilities": { useMultiVenueCapabilities: () => ({ isFetched: true, enabled: multiVenue }) },
    "../../api/client": {},
    "../../stores/authStore": {},
    "../useAuthSession": { useAuthSession: () => ({ sessionKey: "mock" }) },
    "../../utils/signing": {},
    "@tanstack/react-query": { useMutation: options => options },
    "@/features/perps/hooks/useSafeTranslation": { useTranslation: () => ({ t: text => text }) },
    "@/features/perps/utils/formatting": {},
    "@/features/perps/utils/orderFailureReason": {},
    "@/features/perps/hooks/useActiveAddress": { useActiveAddress: () => "0x" + "ab".repeat(20) },
    "@/features/perps/hooks/useSupportedChainId": { useSupportedChainId: () => 42161 },
  });
  for (multiVenue of [false, true]) {
    for (const flags of [{}, { reduceOnly: true }, { closePosition: true }]) {
      const input = { symbol: "ETH", market: multiVenue ? { venue: "BINANCE" } : undefined, ...flags };
      const validationFn = async () => { throw new Error("Reached validation"); };
      await assert.rejects(
        useSubmitOrder().mutationFn({ input, validationFn }),
        flags.reduceOnly || flags.closePosition ? /Reached validation/ : /Referral required/,
      );
    }
  }
  assert.equal(checks, 2);
});

test("only a matching referral receipt or a valid previous link can confirm affiliation", async () => {
  const user = "0x" + "ab".repeat(20);
  const referrerAddress = "0x" + "cd".repeat(20);
  const receipt = { userAddress: user, referrerAddress, linkedAt: 100, code: "DEX", partnerId: "global" };
  const request = { user, code: "DEX", partnerId: "global", signature: "mock", timestamp: 99 };
  let data;
  const api = load("features/perps/api/referrals.ts", {
    "./client": { default: { post: async () => ({ data }), get: async () => ({ data }) } },
    "@/features/perps/lib/string": load("features/perps/lib/string.ts", {}),
  });
  for (const override of [{ userAddress: referrerAddress }, { partnerId: "other" }, { code: "OTHER" },
    { referrerAddress: user }, { linkedAt: 0 }, { referrerAddress: undefined }]) {
    data = { ...receipt, ...override };
    await assert.rejects(api.linkReferralCode(request), /could not be confirmed/);
  }
  data = receipt;
  assert.deepEqual(await api.linkReferralCode(request), receipt);
  const summary = () => api.getUserReferralSummary("global", user);
  for (data of [null, {}, { referredUsers: [], linkedCode: { code: "DEX" } },
    { referredUsers: [], linkedCode: { ...receipt, code: 123 } }]) {
    await assert.rejects(summary(), /Invalid referral summary/);
  }
  data = { referredUsers: [], linkedCode: { code: "OTHER", referrerAddress, linkedAt: 100 } };
  assert.deepEqual(await summary(), data);
});

test("Perps home keeps mobile context while public position links contain only the market", () => {
  const { perpsHomeHref, publicMarketUrl, tradingHome } = load("lib/products.ts", {});
  const privateSearch = "?chain=42161&v=viewer&readonly=1&s=private&ref=code&venue=OTHER";
  assert.equal(perpsHomeHref(privateSearch), tradingHome + "?chain=42161&v=viewer&readonly=1");
  assert.equal(perpsHomeHref("?s=private"), tradingHome);
  assert.equal(publicMarketUrl("https://dex.example", "/trade/ETH", 42161, "BINANCE"),
    "https://dex.example/trade/ETH?chain=42161&venue=BINANCE");
});

test("registration checks recover from errors even with previously valid data", () => {
  let interval;
  const { useAffiliateCodeStatus } = load("features/perps/hooks/useAffiliateCodeStatus.ts", {
    "../config/constants": { resolveCurrentPartnerChainKey: () => "global:42161" },
    "@tanstack/react-query": { useQuery: options => {
      interval = options.refetchInterval;
      return { isError: true, data: { valid: true } };
    } },
    "@/features/perps/api/referrals": {},
    "@/features/perps/config/partners": { publicEnvironment: { affiliateId: "DEX" } },
    "@/features/perps/config/partners/availability": { isPartnerApprovalPending: () => false },
  });
  assert.equal(useAffiliateCodeStatus().registrationSatisfied, false);
  const poll = (status, valid) => interval({ state: { status, data: { valid } } });
  assert.equal(poll("success", true), false);
  assert.equal(poll("success", false), 30_000);
  assert.equal(poll("error", true), 30_000);
});

test("fee-only and executed withdrawals never promise a delayed payout", async () => {
  let status = "EXECUTED";
  const notices = [];
  const account = { refetch: async () => {} };
  const { useWithdraw } = load("features/perps/hooks/mutations/useWithdraw.ts", {
    "@/features/perps/lib/failureReason": { failureReason: String },
    "@/features/perps/utils/collateralDisplay": {},
    "@tanstack/react-query": { useQueryClient: () => ({}), useMutation: options => options },
    "../useAuthSession": { useAuthSession: () => ({ sessionKey: "mock" }) },
    "../useUserAccount": { useUserAccount: () => account },
    "@/features/perps/api/user": { requestWithdrawal: async () => ({ status }) },
    "@/features/perps/api/client": { generateRequestId: () => "mock" },
    "@/features/perps/utils/signing": { signWithdrawal: async () => "mock" },
    sonner: { toast: { loading() {}, success: (title, { description }) => notices.push([title, description]) } },
    "./useDeposit": { useUSDCBalance: () => account },
    "@/features/perps/hooks/useActiveAddress": { useActiveAddress: () => "0x" + "ab".repeat(20) },
    "@/features/perps/hooks/useSafeTranslation": { useTranslation: () => ({ t: text => text }) },
    "../useSupportedChainId": { useSupportedChainId: () => 42161 },
    "@/features/perps/config/constants": { MIN_WITHDRAWAL_AMOUNT: 2000000n, MAX_WITHDRAWAL_AMOUNT: 10000000000n },
    wagmi: { useConfig: () => ({}) },
    "../useLegacyHedgerAccount": {},
    "../useHedgerAccounting": {},
  });
  const withdraw = amount => useWithdraw().mutationFn({ amount, isMax: true, onSuccess() {} });
  await withdraw(0n);
  await withdraw(3000000n);
  status = "PENDING";
  await withdraw(3000000n);
  assert.match(notices[0][1], /No funds will be sent/);
  assert.equal(notices[1][1], "Withdrawal completed.");
  assert.match(notices[2][1], /24-hour/);
});

test("link previews describe only enabled products and respect custom copy", () => {
  const config = loadConfig();
  const metadata = env => config({ APP_NAME: "Atlas", ...env }).brand.metadata;
  assert.equal(metadata({}).title, "Atlas | Spot & Perpetual Trading");
  assert.equal(metadata({}).url, undefined);
  assert.doesNotMatch(metadata({ VITE_ENABLE_PERPS: "false" }).description, /perpetual/i);
  assert.doesNotMatch(metadata({ VITE_ENABLE_SPOT: "false" }).description, /swap|spot/i);
  assert.deepEqual(metadata({ APP_TITLE: "Trade", APP_DESCRIPTION: "Markets", VITE_APP_URL: "https://atlas.example" }),
    { title: "Trade", description: "Markets", url: "https://atlas.example" });
});
