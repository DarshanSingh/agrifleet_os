import base from "@agrifleet/config/vitest";
import { defineConfig } from "vitest/config";

// Unit tests only. Integration tests need a running Supabase: pnpm db:test:integration
export default defineConfig({
  ...base,
  test: { ...base.test, exclude: ["**/node_modules/**", "test/**/*.int.test.ts"] },
});
