import base from "@agrifleet/config/vitest";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  ...base,
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { ...base.test, include: ["src/**/*.test.ts"] },
});
