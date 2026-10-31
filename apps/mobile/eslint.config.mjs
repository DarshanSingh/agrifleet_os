import base from "@agrifleet/config/eslint";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import globals from "globals";

export default defineConfig(
  base,
  {
    ignores: [
      ".expo/**",
      "dist/**",
      "expo-env.d.ts",
      "jest.config.cjs",
      "jest.setup.cjs",
      "eslint.config.mjs",
    ],
  },
  reactHooks.configs.flat.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser, ...globals.jest } },
  },
);
