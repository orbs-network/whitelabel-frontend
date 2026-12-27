import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { excludePrebuiltEnvFiles } from "../scripts/exclude-prebuilt-env.mjs";

test("prebuilt output excludes env mappings and rejects copied env files", t => {
  const dir = mkdtempSync(join(tmpdir(), "prebuilt-env-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const config = join(dir, ".vc-config.json");
  writeFileSync(config, JSON.stringify({
    filePathMap: { ".env": ".env", "config": "../../.env.production.local", "app.js": "app.js" },
  }));
  excludePrebuiltEnvFiles(dir);
  assert.deepEqual(JSON.parse(readFileSync(config, "utf8")).filePathMap, { "app.js": "app.js" });
  writeFileSync(join(dir, ".env.local"), "");
  assert.throws(() => excludePrebuiltEnvFiles(dir), /Unexpected environment file/);
});
