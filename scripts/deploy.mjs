import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { excludePrebuiltEnvFiles } from "./exclude-prebuilt-env.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const args = new Set(process.argv.slice(2));
const usage = "Usage: yarn deploy [--build-only | --dry-run] [--prod]";
if (args.has("--help") || args.has("-h")) {
  console.log(usage);
  process.exit(0);
}
if ([...args].some(arg => !["--prod", "--build-only", "--dry-run"].includes(arg))) {
  throw new Error(usage);
}

const link = ".vercel/project.json";
if (!existsSync(link)) throw new Error("Run vercel link in this checkout first.");
const project = () => JSON.parse(readFileSync(link, "utf8"));
const { projectId, orgId, projectName } = project();
if (!projectId || !orgId) throw new Error("Invalid Vercel link. Run vercel link again.");

process.env.NODE_ENV = "production";
createRequire(import.meta.url)("@next/env").loadEnvConfig(process.cwd(), false);
const env = { ...process.env, VERCEL_PROJECT_ID: projectId, VERCEL_ORG_ID: orgId, VERCEL_TELEMETRY_DISABLED: "1" };
delete env.VERCEL_OIDC_TOKEN;
console.log(`Production project: ${projectName || projectId}`);

function run(...command) {
  if (project().projectId !== projectId || project().orgId !== orgId) throw new Error("Vercel link changed.");
  console.log("vercel", ...command);
  if (args.has("--dry-run")) return;
  const result = spawnSync("vercel", command, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`vercel ${command[0]} failed`);
}

// Fetch missing project settings only. Keep Vercel's cached env out of the local build.
const cache = ".vercel/.env.production.local";
const backup = cache + ".before-build";
if (existsSync(backup)) throw new Error(`Restore ${backup} to ${cache} before retrying.`);
if (!project().settings) run("pull", "--environment", "production", "--yes");
const hideCache = !args.has("--dry-run") && existsSync(cache);
if (hideCache) renameSync(cache, backup);
try {
  run("build", "--prod");
} finally {
  if (hideCache) renameSync(backup, cache);
}
if (!args.has("--dry-run")) {
  if (!existsSync(".vercel/output/config.json")) throw new Error("Missing prebuilt output.");
  excludePrebuiltEnvFiles(".vercel/output");
}
if (args.has("--build-only")) process.exit(0);

// Only pass server settings the app reads, by name. Public Next.js values are compiled in.
const runtimeKeys = [
  "NEXT_PARTNER", "NEXT_DEX_ID", "APP_ID", "APP_NAME", "APP_WORDMARK", "APP_TRADING_LABEL",
  "APP_LOGO_URL", "APP_LOGO_ALT", "APP_ICON_URL", "APP_APPLE_ICON_URL", "APP_TITLE",
  "APP_DESCRIPTION", "APP_DEFAULT_THEME", "APP_PRIMARY_COLOR", "APP_THEME_LIGHT",
  "APP_THEME_DARK", "APP_BUILDER_NAME", "RPC_URL", "RPC_URLS", "RPC_RATE_LIMIT_PER_MINUTE",
  "RPC_LOG_REQUESTS",
].filter(key => env[key] !== undefined);
run("deploy", "--prebuilt", "--prod", "--yes", ...runtimeKeys.flatMap(key => ["--env", key]));
