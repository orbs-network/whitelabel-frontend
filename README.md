# Orbs trading

Perps and Swap share a static Vite app with React Router, one React root, one
Wagmi connection and one RainbowKit wallet chooser. The persistent navbar, theme
switch and footer live in `components/trading-shell.tsx`. Both products use
`lib/partners/orbs-colors.ts` for light and dark colors. The product layouts keep
trading query caches independent. Perps authorization is still required.

Use Node 22.12+ and Yarn Classic. Run `yarn install --frozen-lockfile` and
`yarn dev`, then open http://localhost:3000. Use `yarn build` followed by
`yarn preview` to test the production build at http://localhost:4173.

| URL | Feature |
| --- | --- |
| `/`, `/trade` | Default BTC market |
| `/trade/ETH` | ETH perpetual market |
| `/portfolio` | Perps account |
| `/swap`, `/swap?tab=twap` | Swap and advanced orders |
| `/orders` | Swap activity |

## Configuration

Both products default to enabled. Set `NEXT_PUBLIC_ENABLE_SPOT=false` for Perps only
or `NEXT_PUBLIC_ENABLE_PERPS=false` for Swap only in `.env`. Restart the dev server
or rebuild before deploying. Disabled product links redirect to the enabled product.
At least one product must be enabled.

Use the root `.env.example`. All app settings are public and compiled at build time.
The existing public names remain supported. `VITE_DEX_ID`, `VITE_APP_NAME`,
`VITE_LOGO_URL` and `VITE_WALLETCONNECT_PROJECT_ID` take precedence over
`NEXT_DEX_ID`, `APP_NAME`, `APP_LOGO_URL` and `NEXT_PUBLIC_PROJECT_ID`, respectively.
APP_NAME, APP_LOGO_URL, APP_BUILDER_NAME
and NEXT_PUBLIC_PROJECT_ID apply to both products. Use one public `NEXT_DEX_ID` for both
products. Spot preserves its case for attribution and order history. Perps
uppercases it for referral checks and accepts 1–30 letters (A–Z), digits,
underscores or hyphens. Leave it blank for the unconfigured reference app.
When migrating, replace `NEXT_PLATFORM` and `NEXT_PUBLIC_DEX_ID` with `NEXT_DEX_ID`.
Keep the exact Spot spelling and confirm the uppercased code matches the
registered Perps referral. Resolve differing IDs before rebuilding.
Spot uses public RPCs by default. Partners can configure browser-safe
`VITE_RPC_URLS` or point `VITE_RPC_GATEWAY` at an external gateway that keeps
provider credentials private. Remove legacy `RPC_URL` and `RPC_URLS` before
building. Never copy secret URLs into public settings. See [Swap configuration](SWAP.md).

During local development, `yarn dev` forwards Perps REST through `/__backend`
and the account WebSocket through `/__backend-ws`. These paths target the live
public backend. Use read-only checks unless you intend to trade. Spot RPCs and
exchange market streams still connect directly.

In preview and production the browser calls `https://perps-api.orbs.network`
directly for all Perps REST requests, including authenticated reads and writes.
Allow each deployment origin on
the backend for both REST and WebSocket upgrades. CORS must permit GET,
POST, DELETE and preflight OPTIONS with Content-Type, Authorization,
X-Partner-ID, X-Partner-Chain-Key and X-Chain-ID. Include CORS headers on
error responses too, especially the v2 capabilities 404. Binance and
Hyperliquid streams also connect directly from the browser.

The app checks `/api/v2/capabilities` for the global partner. A 404 with a
single-venue TEE configuration selects the existing Binance flow. Other errors
or conflicting versions block new orders. With v2, the picker requires matching
market identities and opening policies from the API and TEE. Venue data selects
the network for Binance and Hyperliquid streams. Charts, books, positions and
signed orders retain the selected venue. Account and portfolio reads use the
authorized session.

Visible signed-in tabs subscribe to orders, positions and fills at
`wss://perps-api.orbs.network/ws` using a session signature. Events trigger
fresh REST reads for the active account. Polling also reconciles missed
events and continues if the socket is unavailable.

Visible tabs refresh account data every 4 seconds with positions or open orders
and every 15 seconds otherwise. Trade and order history refresh every 10 seconds
while mounted. Signed-in users receive fill notifications from new trade IDs.

## Branding and updates

Use [whitelabel-launch](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-launch/SKILL.md)
for a new site and [whitelabel-update](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-update/SKILL.md)
for template updates. To add [Spot](https://github.com/orbs-network/agent-skills/blob/master/skills/add-spot/SKILL.md)
or [Perps](https://github.com/orbs-network/agent-skills/blob/master/skills/add-perps/SKILL.md),
reuse the checkout, ID and URL. Ask whether the new product should reuse the existing
theme or have its own palette. Keep the site name, logo and mode switch shared.
Rebuild and redeploy to the same URL, then verify both products there.

Spot and Perps share the same light and dark defaults. Use `APP_PRIMARY_COLOR`
for a shared palette. To customize one product, edit its theme in
[`spot-theme.ts`](lib/partners/spot-theme.ts) or [`perps-theme.ts`](lib/partners/perps-theme.ts).
Each file can override individual styles in either mode, for example
`dark: { colors: { primary: "#ac3399" } }`. Unspecified values inherit the
shared theme. Use six-digit hex colors for Perps chart tokens.
See [branding](SWAP.md) for shared settings.

## Code layout

- `app/` defines client routes and layouts.
- `features/swap/` and `features/advanced-order/` own their forms and submission flows.
- `features/order-history/` shares the Activity view between the modal and `/orders`.
- `lib/spot/` and `lib/swap/` contain SDK integration, execution and recovery logic.
- `features/perps/` owns Perps trading and portfolio code.

## Shared UI

Spot and Perps use the controls in `components/ui`. Use `Dialog` and
`DialogContent` for modals. They switch to a bottom drawer below 768px.
Keep workflow content and transaction logic in the feature. Add reusable
variants to the shared controls. Use `Button unstyled` for custom triggers
that supply their own layout and styles.

## Static deployment

Run `yarn build` and publish `dist/` at the origin root. Serve existing files
first and rewrite other paths to `/index.html` so refreshing a market or order
link works. Vercel and Netlify rules are included. For existing projects, switch
the framework preset to Vite and remove any override pointing to `.next`.
The app needs no server functions. Configure public settings before building
and rebuild after changes. Check API and WebSocket access from each site origin.

For a local build, use `.env.production.local` or shell variables. The latter
take precedence. Keep env files out of Git.

- `yarn deploy --build-only` builds and checks the static Vercel package locally.
- To publish, install the Vercel CLI, run `vercel login` and `vercel link` in this checkout.
- `yarn deploy --dry-run` shows the linked project and commands.
- `yarn deploy` rebuilds locally and publishes the prebuilt output to **production**.

## Checks

Run `yarn test` for the Spot, Perps and shared UI tests. Run `yarn typecheck`,
`yarn lint` and `yarn check:public` before publishing.

For browser tests run `yarn playwright install chromium` once or set
`TEST_CHROME_CHANNEL=chrome` to use installed Chrome.
With both products enabled and the app running, run `yarn test:routes`.
Set `TEST_ORIGIN` if the server uses a different address from `http://localhost:3000`.

For the read-only Perps browser check, run `node --test tests/perps-markets.mjs`. The check requires Binance exchange info and the public
Perps market catalogue. It opens the market selector on desktop and mobile,
changes categories, visits Swap and returns to ETH without connecting a wallet.
