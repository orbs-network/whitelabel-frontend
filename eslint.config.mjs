import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

const eslintConfig = defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ["**/*.{tsx,ts}"], extends: [reactHooks.configs.flat.recommended] },
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}", "features/swap/**/*.{ts,tsx}", "features/order-history/**/*.{ts,tsx}", "features/wallet-connection/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{
        group: ["@/features/developer-tools/*", "@/features/eip712-inspector/*", "**/developer-tools/*", "**/snippets/*"],
        message: "Use the build-selected @developer-tools or @developer-inspector boundary. Production modules must not import developer implementations.",
      }] }],
    },
  },
  globalIgnores(["dist/**", ".next/**", ".vercel/**", "out/**", "build/**"]),
]);

export default eslintConfig;
