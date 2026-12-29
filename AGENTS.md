# Whitelabel project guidance

Read [README.md](README.md) for the current app configuration, build and checks.
Use [SWAP.md](SWAP.md) for Spot settings. Follow the relevant shared workflow
and its linked references for partner requests.

- [Launch or preview a DEX](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-launch/SKILL.md)
- [Add Spot or Perps to an existing site](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-add-product/SKILL.md)
- [Change branding or product themes](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-theme/SKILL.md)
- [Update a customized checkout](https://github.com/orbs-network/agent-skills/blob/master/skills/whitelabel-update/SKILL.md)

## Configuration

Preserve the existing checkout, deployment URL, APP_ID and enabled products.
Check `.env.example` and `scripts/public-env.ts`. Keep `VITE_SPOT_DEX_ID` and
`VITE_PERPS_DEX_ID` independent. Preserve the exact Spot spelling and verify
the Perps referral separately. All Vite app settings are public. Keep secrets
out of the bundle and use read-only checks against live services.

## Local workflow

Use Node 22.12+ and Yarn Classic. Install with `yarn install --frozen-lockfile`
and start the local preview with `yarn dev`. Restart after environment changes.
Run `yarn test`, `yarn typecheck`, `yarn lint`, `yarn check:public` and
`yarn build` for release checks. Use `yarn preview` to inspect the production
build. Follow the user's approval requirements before any public upload.
