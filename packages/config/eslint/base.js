// Shared ESLint flat config for every AgriFleet OS workspace.
// Apps extend this and add framework rules (Next.js, React Native) on top.
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export const ignores = [
  "**/node_modules/**",
  "**/dist/**",
  "**/.next/**",
  "**/.expo/**",
  "**/coverage/**",
  "**/.turbo/**",
];

export default defineConfig(
  { ignores },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...globals.node },
    },
    rules: {
      // Explicit type-only imports keep server-only modules out of client bundles.
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // Rule 14: no stray logging of customer data. Use the structured logger (added later).
      "no-console": ["error", { allow: ["warn", "error"] }],
      eqeqeq: ["error", "always"],
      "no-restricted-syntax": [
        "error",
        {
          // Rule: the service-role key must never be referenced from shared or client code.
          selector: "Literal[value=/SERVICE_ROLE/i]",
          message:
            "Service-role credentials must never appear in app or shared code. Use a secure database function or Edge Function.",
        },
        {
          selector: "MemberExpression[property.name=/SERVICE_ROLE/i]",
          message:
            "Service-role credentials must never appear in app or shared code. Use a secure database function or Edge Function.",
        },
      ],
    },
  },
  {
    files: ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
);
