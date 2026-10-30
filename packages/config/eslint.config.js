import { defineConfig } from "eslint/config";
import base from "./eslint/base.js";

export default defineConfig(base, {
  // This package defines the service-role guardrail and tests it with deliberate
  // violations, so the rule is switched off here only. Every other workspace keeps it.
  files: ["eslint/base.js", "test/eslint-guardrails.test.ts"],
  rules: { "no-restricted-syntax": "off" },
});
