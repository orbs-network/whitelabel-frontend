import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

test("Spot and Perps use the app's shared UI primitives", () => {
  const violations = []
  for (const root of ["app", "features", "components"]) {
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue
      const path = join(entry.parentPath, entry.name).replaceAll("\\", "/")
      if (path.startsWith("components/ui/")) continue
      const source = readFileSync(path, "utf8")
      const nativeControl = /<(?:button|input|select|textarea|table|dialog)\b/.test(source)
      if (
        nativeControl ||
        path.includes("/components/ui/") ||
        /from\s*["'](?:@radix-ui\/react-[^"']+|vaul)["']/.test(source)
      ) {
        violations.push(path)
      }
    }
  }
  assert.deepEqual(violations, [], "Put reusable controls and Radix or Vaul integrations in components/ui")
})
