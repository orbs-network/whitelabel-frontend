import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

const buildOnly = args.has("--build-only");
const dryRun = args.has("--dry-run");
const link = ".vercel/project.json";
function readProject() {
  if (!existsSync(link)) throw new Error("Run vercel link in this checkout first.");
  const project = JSON.parse(readFileSync(link, "utf8"));
  if (!project.projectId || !project.orgId) throw new Error("Invalid Vercel link. Run vercel link again.");
  return project;
}

function run(bin, ...command) {
  console.log(bin, ...command);
  if (dryRun) return;
  const result = spawnSync(bin, command, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${bin} ${command[0]} failed`);
}

const project = buildOnly ? undefined : readProject();
if (project) console.log("Production project", project.projectName || project.projectId);
run("yarn", "build");
if (!dryRun) {
  if (!existsSync("dist/index.html")) throw new Error("Missing static build.");
  excludePrebuiltEnvFiles("dist");
  // Recreate the output so a previous framework build cannot ship stale functions.
  rmSync(".vercel/output", { recursive: true, force: true });
  cpSync("dist", ".vercel/output/static", { recursive: true });
  writeFileSync(".vercel/output/config.json", JSON.stringify({
    version: 3,
    routes: [{ handle: "filesystem" }, { src: "/.*", dest: "/index.html" }],
  }));
}
if (project) {
  const current = readProject();
  if (current.projectId !== project.projectId || current.orgId !== project.orgId) throw new Error("Vercel link changed.");
  process.env.VERCEL_PROJECT_ID = project.projectId;
  process.env.VERCEL_ORG_ID = project.orgId;
  process.env.VERCEL_TELEMETRY_DISABLED = "1";
  delete process.env.VERCEL_OIDC_TOKEN;
  run("vercel", "deploy", "--prebuilt", "--prod", "--yes");
}
