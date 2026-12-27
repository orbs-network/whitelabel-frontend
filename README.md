# Orbs trading

Perps and Swap share one Next.js App Router project, one React root and one
Wagmi connection and RainbowKit wallet chooser. The persistent navbar, theme
switch and footer live in `components/trading-shell.tsx`. Both products use
`lib/partners/orbs-colors.ts` for light and dark colors. The route groups keep
trading query caches independent. Perps authorization is still required.

Use Node 22.12+ and Yarn Classic. Run `yarn install --frozen-lockfile` and
`yarn dev`, then open http://localhost:3000. Use `yarn build` followed by
`yarn start` for the production server.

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

Use the root `.env.example`. Keep RPC credentials server-side. NEXT_PUBLIC_
values are included in browser assets. APP_NAME, APP_LOGO_URL, APP_BUILDER_NAME
and NEXT_PUBLIC_PROJECT_ID apply to both products. Use one public `NEXT_DEX_ID` for both
products. Spot preserves its case for attribution and order history. Perps
uppercases it for referral checks and accepts 1–30 letters (A–Z), digits,
underscores or hyphens. Leave it blank for the unconfigured reference app.
When migrating, replace `NEXT_PLATFORM` and `NEXT_PUBLIC_DEX_ID` with `NEXT_DEX_ID`.
Keep the exact Spot spelling and confirm the uppercased code matches the
registered Perps referral. Resolve differing IDs before rebuilding.
See [Swap configuration](SWAP.md) for
product-specific settings.

Next.js forwards Perps REST requests under `/api/v1/*` and the public v2
methods listed in `app/api/v2/[...path]/route.ts` to the same Perps API.
The browser calls the DEX origin, so REST does not require adding the DEX
domain to the Perps CORS allowlist. Binance market streams connect directly
from the browser. If Binance REST fails, price snapshots fall back to Perps REST.

The app checks `/api/v2/capabilities` for the global partner. A 404 with a
single-venue TEE configuration selects the existing Binance flow. Other errors
or conflicting versions block new orders. With v2, the picker requires matching
market identities and opening policies from the API and TEE. Venue data selects
the network for Binance and Hyperliquid streams. Charts, books, positions and
signed orders retain the selected venue. Account and portfolio reads use the
authorized session.

Visible tabs refresh account data every 4 seconds with positions or open orders
and every 15 seconds otherwise. Trade and order history refresh every 10 seconds
while mounted. Signed-in users receive fill notifications from new trade IDs.
No Perps WebSocket relay or origin configuration is needed.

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

- `app/` defines routes, layouts and server endpoints.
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

## Deploy a local build to Vercel

Install the Vercel CLI, run `vercel login`, then `vercel link` to select the
project for this checkout. Keep production values in the local Next.js env
files, such as `.env.production.local`. Shell variables take precedence.
The first build pulls missing project settings. The script temporarily sets
aside Vercel's cached production env during the build.

- `yarn deploy --dry-run` shows the project and commands without building or publishing.
- `yarn deploy --build-only` builds and checks `.vercel/output` locally.
- `yarn deploy` builds locally and publishes the prebuilt output to **production**.

Keep env files out of Git. The script strips env file references from function
manifests and rejects env files in the output. Public settings are compiled
into the app. The script forwards configured branding, partner and RPC values
to Vercel functions for this deployment by name. Keep secrets out of public
settings. Review existing project variables for any additional runtime defaults.

## Checks

Run `yarn test` for the Spot, Perps and shared UI tests. Run `yarn typecheck`,
`yarn lint` and `yarn check:public` before publishing.

With both products enabled and the server running, run `yarn test:routes`.
Set `TEST_ORIGIN` if the server uses a different address from `http://localhost:3000`.

For the read-only Perps browser check, run `yarn playwright install chromium`
once, then `node --test tests/perps-markets.mjs` against the running app.
Set `TEST_CHROME_CHANNEL=chrome` to use installed Chrome or `TEST_ORIGIN` to
change the origin. The check requires Binance exchange info and the public
Perps market catalogue. It opens the market selector on desktop and mobile,
changes categories, visits Swap and returns to ETH without connecting a wallet.
