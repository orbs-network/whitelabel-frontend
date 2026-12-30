# Spot integration example

Use this repository to add Spot swaps, TWAP, limit, stop-loss, or take-profit orders to an app.
It uses `@orbs-network/spot-ui` 2.2.19 with the app’s own wallet and UI.

## Start here

1. Read [the example guide](examples/spot/README.md), then choose [swaps](examples/spot/spot-swap.ts) or [advanced orders](examples/spot/advanced-orders.ts).
2. Adapt that flow to your app’s wallet, tokens, chain, and Spot partner. Reuse your existing services.
3. Validate the integration with the checks below and the browser demo.

For SDK integration guidance, start with [the example guide](examples/spot/README.md)
and the version-matched skills bundled with the installed SDK.

## White-label setup

Copy `.env.example` to `.env.local` and configure your brand before building.
The app uses the default public RPC endpoint from each chain definition without
additional setup. Set `VITE_WALLETCONNECT_PROJECT_ID` to enable
WalletConnect and mobile pairing; without it, browser-injected wallets and Safe
apps can still connect. `APP_ID` identifies the fork in RPC requests; give each
deployment a stable, unique ID. Every fork uses the reference layout independently
of `APP_ID` and `VITE_SPOT_PARTNER`. Set `APP_NAME`, `APP_WORDMARK`, `APP_LOGO_URL`, `APP_LOGO_ALT`,
`APP_ICON_URL`, `APP_APPLE_ICON_URL`, `APP_TITLE`, `APP_DESCRIPTION`,
`APP_TRADING_LABEL` and `VITE_APP_URL` for your brand and wallet metadata. Put local images in
`public/` and refer to them by an absolute path such as `/brand/logo.svg`.
Leave the optional wordmark empty if the logo already contains your name.

`APP_DEFAULT_THEME` chooses `light` or `dark` on a first visit; visitors can
still switch modes. Set `APP_PRIMARY_COLOR` to a six-digit hex color (for example,
`APP_PRIMARY_COLOR='#2563eb'`) to generate coordinated light and dark palettes. Set a non-Orbs `APP_ID` for custom branding. `APP_THEME_LIGHT` and `APP_THEME_DARK` are JSON objects
containing any of the style and color properties in
[PartnerStyles](lib/partners/types.ts). For example:

```dotenv
APP_THEME_LIGHT='{"fontFamily":"Arial, sans-serif","radius":"1rem","colors":{"background":"#ffffff","primary":"#175cd3","primaryForeground":"#ffffff"}}'
APP_THEME_DARK='{"colors":{"background":"#101828","primary":"#84adff","primaryForeground":"#101828"}}'
```

Without `APP_PRIMARY_COLOR`, unspecified values retain the reference palette.
With it, explicit theme JSON values override the generated palette. Check text
contrast and branding in both modes. Color values are CSS
values; avoid semicolons or braces. Settings are applied at build time: rebuild
when changing them. Keep secrets out of all branding and browser settings.


Set `VITE_SPOT_DEX_ID` to your platform ID to tag quotes and submissions and filter order history.
A nonblank platform ID selects `launch` by default. Without a platform ID, `VITE_SPOT_PARTNER` defaults to `launch`.
With developer tools enabled, open `?debug=true` to switch partners or select Launch and apply
a platform ID (`?debug=true&partner=launch&platformId=example`). Choose **Reset** to restore the configured ID. Switching away from Launch removes the override.
Both values are public and included in the rendered page. Reload the page after editing them in local development.
Confirm that the partner is enabled for the chains you intend to support
before live trading. The developer playground at `/dev` includes the Demo and SDK examples when enabled.

Spot SDK analytics is disabled for playground clients.

## Prefill order duration

Use `/?tab=limit&orderDuration=30m` to start a limit order with a 30-minute expiry.
TWAP, Stop Loss and Take Profit also support `orderDuration`. Use a positive whole
number followed by `m`, `h` or `d`, such as `1h`, `24h` or `7d`. Manual edits
take precedence. Malformed values fall back to the usual defaults. The SDK
validates the duration against the order schedule. Swap ignores this parameter.

## Override the Spot RPC during development

Run `yarn dev` and use the site's browser console. For a persistent local override,
set `localStorage.setItem("rpcUrl", "http://localhost:8545")`. Clear it with
`localStorage.removeItem("rpcUrl")`. The next Spot read picks up the change.

For a temporary override, encode the entire RPC URL as one query parameter.
This takes precedence over local storage and is never saved automatically.

```js
const rpcUrl = "https://rpcman.orbs.network/rpc?chainId=43114&appId=twap-ui&key=EXAMPLE";
location.assign("/swap?" + new URLSearchParams({ rpcUrl }));
```

Both sources accept `rpcUrl` or `rpc`. Spot replaces an existing `chainId` with
the network for each read and adds it for RPCMan if missing. Other parameters
are preserved. A fixed endpoint must return the requested network on `eth_chainId`.
Use only trusted browser-safe endpoints. URLs can appear in logs and history,
and scripts on the same origin can read local storage. Perps and production
builds ignore these overrides.

## Deploy your fork

1. In `.env.local`, set your brand and `VITE_SPOT_PARTNER`. To enable WalletConnect,
   create a partner-owned project, set `VITE_WALLETCONNECT_PROJECT_ID`, and allow the
   exact site origin in its dashboard. Set `VITE_APP_URL` to that origin.
2. Leave RPC settings empty to use public endpoints. Browser reads check
   `eth_chainId`, retry rate limits and use fallback URLs where available.
   Providers see the user's IP and wallet address. Public endpoints can throttle
   traffic. Run `yarn check:public-rpcs` for a point-in-time check of browser CORS,
   network IDs and multicall support. Test capacity separately.
3. To limit Spot to specific networks, set a public mapping such as
   `VITE_RPC_URLS='{"1":"https://ethereum.example","56":"https://bsc.example"}'`.
   Alternatively, set `VITE_RPC_GATEWAY` to a browser-accessible gateway that
   accepts `chainId` and `appId` query parameters. With both set, unmapped chains
   use the gateway. Enforce rate limits and keep provider keys at the gateway.
   All URLs are visible to users and must permit the site origin. Remove legacy
   private `RPC_URLS` and `RPC_URL` before building.
4. Publish `dist/` with fallback to `/index.html` for client routes. Rebuild when
   public settings change. See [deployment](README.md#static-deployment).
5. Run `yarn typecheck`, `yarn lint`, `yarn build`, and `yarn audit --groups dependencies`.
   On the actual host, verify each enabled network's RPC chain, token data, prices,
   quotes, and wallet connection. Confirm partner activation separately; use
   read-only checks unless real trading is explicitly authorized.

## Set up a fork with an agent

Skills in the shared [agent-skills repository](https://github.com/orbs-network/agent-skills) guide an agent through branding, configuration, and
verification: [whitelabel-launch](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-launch/SKILL.md)
and [whitelabel-theme](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-theme/SKILL.md). In an agent chat opened
on your fork, you can start with a prompt such as:

> Use whitelabel-launch to brand this app as Acme Swap. Use my logo at
> `./acme-logo.svg`, a dark theme, and `#3b82f6` as the primary color.
> Choose sensible defaults for missing visual details and show me the local
> preview.

Production builds disable developer routes and partner/backend query overrides by default.
On [the Orbs demo](https://trade.orbs.network/swap?debug=true), `?debug=true` exposes
only the Spot partner selector when no Spot DEX ID is configured. API and platform ID
overrides remain disabled.
With no setting, `yarn dev` enables them. If you copied `.env.example`, set
`VITE_DEVELOPER_TOOLS=true` in `.env.development.local` for local development only.
Keep `VITE_DEVELOPER_TOOLS=false` on partner deployments.

For Portal launches, set `VITE_BUILDER_NAME` to the confirmed public builder name in the build environment. Leave it empty for an unbranded reference build. Run `SPOT_BRAND_PREVIEW=false yarn dev` and verify the regular trading page, including the exact “Operated by: ” footer, on desktop and mobile before uploading. Keep the wallet disconnected.

For diagnostics only, run `SPOT_BRAND_PREVIEW=true yarn dev` to review the configured brand mark, palette and swap panels locally. This view mounts no wallet or trading providers. Restart normally for live interface checks. Production always uses the regular setup checks.

Supply your actual Spot partner identifier and partner-owned WalletConnect configuration
when available. RPC configuration is optional. Never paste private keys or seed phrases into
an agent prompt. For a later appearance-only change, ask for `whitelabel-theme`.
Configure deployment for your own fork and hosting project.

## The SDK flow

The swap form accepts an input amount or a receive target. Output entry calls
`client.getQuote({ inToken, outToken, outAmount, user, slippage })` for the same pair.
Review the returned `quote.request.inAmount` as the fixed spend before wallet actions.
Both quote directions use the selected slippage percentage, which defaults to 0.75% in Auto mode.
Token prices are cached separately for USD displays and minimum-value checks.
Review displays the percentage captured in the quote.
Preparation signs that percentage in basis points and preserves the quote's minimum unchanged.

After wrapping and approval, the app checks the quote age immediately before signing.
It reuses quotes up to and including 60 seconds old. For an older quote, it fetches the
same fixed input and signs the returned minimum. The signed order expires three minutes after preparation.

The host confirms wrapping and allowance, then prepares, signs, and submits:

```ts
const signingQuote = Date.now() - quote.receivedAt > 60_000
  ? await client.getQuote({ ...quote.request, signal })
  : quote;
const prepared = await client.prepareSwap({ quote: signingQuote, account, signal });
const { signerAddress, typedData } = prepared.signingRequest;
const signature = await walletClient.signTypedData({ ...typedData, account: signerAddress });
const accepted = await client.submitSwap(prepared.order, signature);
// Acceptance is not a fill. Poll client.getOrder({ orderId: accepted.id, signal }).
```

Advanced orders use `calculateOrder({ orderType, ...inputs })`, then
`client.prepareOrder({ form, account, inputTokenAddress, outputTokenAddress })` and `client.submitOrder`.
The [standalone examples](examples/spot/) show the surrounding wallet steps and status handling.

## Find the app implementation

| Task | Start with |
| --- | --- |
| Quote request and request identity | [lib/swap/quotes.ts](lib/swap/quotes.ts) |
| Token USD-price cache | [lib/spot/prices.ts](lib/spot/prices.ts) |
| Swap wallet sequence | [lib/swap/execution.ts](lib/swap/execution.ts) |
| Fill polling | [lib/swap/settlement.ts](lib/swap/settlement.ts) |
| Reload recovery | [lib/swap/activity.ts](lib/swap/activity.ts) |
| Advanced-order calculation | [features/advanced-order/use-order-form.ts](features/advanced-order/use-order-form.ts) |
| Advanced-order wallet sequence | [lib/spot/execution.ts](lib/spot/execution.ts) |
| Wallet adapter | [lib/spot/use-wallet-interactions.ts](lib/spot/use-wallet-interactions.ts) |
| Client cache and wallet history | [lib/spot/queries.ts](lib/spot/queries.ts) |
| Cancellation | [lib/spot/cancellation.ts](lib/spot/cancellation.ts) |
| Downloadable code source | [sdk-flow-examples.ts](features/developer-tools/snippets/sdk-flow-examples.ts) |

Execution modules work independently of React. React hooks connect them to the playground’s state,
wallet, and controls. Use the standalone examples to learn the SDK calls; use the app executors
when studying duplicate guards, wallet changes, and background submissions.

## Run and verify

Use Node 22.23.1 and Yarn 1.22.22, the versions used to verify this app.

```bash
yarn install --frozen-lockfile
yarn dev
```

Open [the developer playground](http://localhost:3000/dev). Select a pair, enter an amount,
and choose **Demo** to step through the integration without signing or submitting.
Use `/dev?tab=twap` for advanced orders and `/dev/orders?mockorders=true` for sample history.
For WalletConnect, allow the exact site origin in the Reown project dashboard;
`VITE_APP_URL` supplies wallet metadata and does not replace that allowlist.

```bash
yarn typecheck  # Includes the standalone TypeScript examples
yarn lint
yarn build
```

Keep the standalone examples aligned with the playground downloads in
`features/developer-tools/snippets/sdk-flow-examples.ts`.

SDK instructions matching the installed version are bundled under
`node_modules/@orbs-network/spot-ui/dist/integration-skills/`: `spot-swap-integration/SKILL.md`
for swaps and `spot-advanced-orders-integration/SKILL.md` for advanced orders, history, and cancellation.
See also the SDK repository guides for [swaps](https://github.com/orbs-network/spot-ui/tree/master/skills/spot-swap-integration)
and [advanced orders](https://github.com/orbs-network/spot-ui/tree/master/skills/spot-advanced-orders-integration),
[integration documentation](https://docs.orbs.com/), and [live playground](https://spot-app.orbs.com/).
