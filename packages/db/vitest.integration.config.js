import base from "@agrifleet/config/vitest";
import { defineConfig } from "vitest/config";

// Runs against a live Supabase (local stack). Started via: pnpm db:test:integration
export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ["test/**/*.int.test.ts"],
    testTimeout: 30_000,
    // Tests create users and organizations; run files one at a time.
    fileParallelism: false,
  },
});
