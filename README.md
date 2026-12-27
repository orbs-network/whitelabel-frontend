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
| `/portfolio`, `/explorer` | Perps account and rollups |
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
registered Perps referral. Resolve differing IDs before rebuilding. NEXT_PUBLIC_SWAP_ANALYTICS_URL enables
optional Swap host funnel events. See [Swap configuration](SWAP.md) for
product-specific settings.

Next.js forwards Perps REST requests under `/api/v1/*` in all environments.
The browser calls the DEX origin, so REST does not require adding the DEX
domain to the Perps CORS allowlist. Binance market streams connect directly
from the browser. If Binance REST fails, price snapshots fall back to Perps REST.

Visible tabs refresh account data every 4 seconds with positions or open orders
and every 15 seconds otherwise. Trade and order history refresh every 10 seconds
while mounted. Signed-in users receive fill notifications from new trade IDs.
No Perps WebSocket relay or origin configuration is needed.

## Shared UI

Spot and Perps use the controls in `components/ui`. Use `Dialog` and
`DialogContent` for modals. They switch to a bottom drawer below 768px.
Keep workflow content and transaction logic in the feature. Add reusable
variants to the shared controls. Use `Button unstyled` for custom triggers
that supply their own layout and styles.

Run `yarn test:ui` to check for feature-local UI folders, direct Radix or
Vaul imports, and native controls outside the shared library.

## Checks

Run `yarn typecheck`, `yarn lint` and `yarn check:public`. With the server running,
run `yarn test:routes` (set TEST_ORIGIN for another port). Swap regression commands
are `yarn test:swap`, `yarn test:rpc-order`, `yarn test:balance-refresh` and
`yarn test:submission-recovery`.
