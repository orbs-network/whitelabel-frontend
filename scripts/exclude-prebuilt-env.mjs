import { readdirSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const envPath = /(?:^|[/\\])\.env(?:$|\.)/;

// Next.js functions can reference files outside the output via filePathMap.
// Strip these references and fail closed on physical copies or env symlinks.
export function excludePrebuiltEnvFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (envPath.test(entry.name) || (entry.isSymbolicLink() && envPath.test(readlinkSync(path)))) {
      throw new Error(`Unexpected environment file in deployment output: ${path}`);
    }
    if (entry.isDirectory()) {
      excludePrebuiltEnvFiles(path);
    } else if (entry.isFile() && entry.name === ".vc-config.json") {
      const config = JSON.parse(readFileSync(path, "utf8"));
      let changed = false;
      for (const [file, source] of Object.entries(config.filePathMap ?? {})) {
        if (envPath.test(file) || envPath.test(source)) {
          delete config.filePathMap[file];
          changed = true;
        }
      }
      if (changed) writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
    }
  }
}
