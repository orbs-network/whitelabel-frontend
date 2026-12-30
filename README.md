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
| `/trade/portfolio` | Perps account (legacy `/portfolio` redirects here) |
| `/swap`, `/swap?tab=twap` | Swap and advanced orders |

For Spot orders, click **Activity** in the Swap panel. The modal shows swaps and orders
for the connected wallet. Share the Swap link for this flow.

## Configuration

Both products default to enabled. Set `VITE_ENABLE_SPOT=false` for Perps only
or `VITE_ENABLE_PERPS=false` for Swap only in `.env`. Restart the dev server
or rebuild before deploying. Disabled product links redirect to the enabled product.
At least one product must be enabled.

Use the root `.env.example`. All app settings are public and compiled at build time.
Set the two product IDs independently in your local environment and hosting settings.

- `VITE_SPOT_DEX_ID` preserves the exact platform ID for quotes, submissions and history.
- `VITE_PERPS_DEX_ID` is the registered Perps referral. It is uppercased and must
  contain 1–30 ASCII letters, digits, underscores or hyphens when set. Perps ignores referral codes in URL query parameters.
- `VITE_BUILDER_NAME`, `VITE_WALLETCONNECT_PROJECT_ID` and `VITE_APP_URL` apply
  to both products. `VITE_APP_NAME` and `VITE_LOGO_URL` override `APP_NAME` and `APP_LOGO_URL`.
- Shared links use the brand name and enabled products. Override the copy with
  `APP_TITLE` and `APP_DESCRIPTION`. Set `VITE_APP_URL` to the public site origin
  for absolute preview URLs. On Vercel the deployment domain is used as a fallback.
  Custom brands can set `VITE_SOCIAL_IMAGE_URL` to a public 1200 × 630 PNG or
  JPEG URL (or a path such as `/preview.png` for a file in `public/`).

For existing deployments, migrate each product to its registered ID. If both
used one ID, copy it to both fields. A missing field falls back to `VITE_DEX_ID`
or `NEXT_DEX_ID`, then the older product-specific `NEXT_PLATFORM` (Spot) or
`NEXT_PUBLIC_DEX_ID` (Perps). An explicitly blank field opts out of fallback.
Remove obsolete values once local and hosted settings match.

Replace `NEXT_PUBLIC_` with `VITE_` for product flags, app URL, developer
tools, the Orbs connect modal and Spot docs URL. Use `VITE_SPOT_PARTNER` for
`NEXT_PARTNER`, `VITE_WALLETCONNECT_PROJECT_ID` for `NEXT_PUBLIC_PROJECT_ID`
and `VITE_BUILDER_NAME` for `APP_BUILDER_NAME`. The build still accepts old names.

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

## Footer attribution

The footer shows “Powered by Orbs” on Spot only when the Portal platform
lookup returns the exact configured Spot ID in `partner_id` and, if present,
`uuid`. On Perps the browser must be able to read the public Perps API's
`/health` endpoint directly from the current origin, even in development.
Referral registration alone cannot confirm CORS access. The footer rechecks
the current product every minute while visible. Missing approval or failed
checks hide the badge and leave the operator name and links in place.

## Whitelabel analytics

The app sends load events to the Orbs BI `whitelabel-ui` collector automatically.
Each document load sends one best-effort `whitelabel.loaded` event. In-app
navigation, the developer playground and active Spot debug overrides are excluded.
The event includes a random event ID, load timestamp, origin, app ID, brand,
builder, default theme, development flag, initial product, enabled products,
partner names and configured DEX IDs. It excludes wallet data, URL parameters,
RPC settings and raw API responses.

- `spotIdActive` indicates a valid platform fee configuration (`spotStatus`
  is `configured`, including zero fees, or `not_found` for a 404). A valid
  response includes `spotFeeBps`.
- `perpsIdActive` indicates a registered referral (`perpsStatus` is
  `registered` or `pending`). Neither check establishes trading access.
- Each status can also be `disabled`, `unconfigured` or `unknown` (failed,
  malformed or timed out after three seconds). The corresponding active
  boolean is omitted in those cases.

## Branding and updates

First check which products are deployed for this DEX. Verify the live screens
after redirects at `/swap` and `/trade/BTC` against the hosting project. Reuse
an existing site or local preview. If the target is unclear, confirm it before cloning.

Use [whitelabel-launch](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-launch/SKILL.md)
for a new site and [whitelabel-update](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-update/SKILL.md)
for template updates. To [add Spot or Perps](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-add-product/SKILL.md),
reuse the checkout and URL, preserving the existing product’s ID. Show the full app and share local links to both products.
Offer theme changes for Spot, Perps or both, together or independently. Keep the site name, logo and mode switch shared.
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
- `features/order-history/` provides the Swap Activity modal, individual order details and developer samples.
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

Developer tools default to off in builds and on in the development server.
Set `VITE_DEVELOPER_TOOLS=true` in `.env.development.local` to override an
explicit false setting for local development only.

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
Before enabling Perps, run `yarn check:perps-origin https://your-domain.example`
for each deployment origin. This checks public API reads and the WebSocket
handshake in an isolated browser without logging in or placing orders.
If blocked, have the authorized operator approve the registered DEX website
in the Perps admin panel and rerun the check. A passing local proxy test
does not verify production access.

With both products enabled and the app running, run `yarn test:routes`.
Set `TEST_ORIGIN` if the server uses a different address from `http://localhost:3000`.

For the read-only Perps browser check, run `node --test tests/perps-markets.mjs`. The check requires Binance exchange info and the public
Perps market catalogue. It opens the market selector on desktop and mobile,
changes categories, visits Swap and returns to ETH without connecting a wallet.
