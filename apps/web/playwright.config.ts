import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the built web app and a LOCAL Supabase.
 * Run from the repo root with: pnpm e2e   (scripts/dev/e2e.sh sets everything up)
 *
 * Projects:
 *  - smoke-*: no database needed (redirects, headers, i18n, client validation)
 *  - full-*:  sign-up, onboarding, dashboard, roles, isolation (needs pnpm db:start)
 */
const PORT = Number(process.env["E2E_PORT"] ?? 3200);
const hasDb = Boolean(process.env["E2E_DB_URL"]);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"] ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "smoke-desktop", testMatch: /smoke\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
    ...(hasDb
      ? [
          {
            name: "full-desktop",
            testMatch: /(full|team|machines|jobs|costs|dues|settings)\.spec\.ts/,
            use: { ...devices["Desktop Chrome"] },
          },
          {
            name: "full-phone",
            testMatch: /phone\.spec\.ts/,
            use: { ...devices["Pixel 7"], browserName: "chromium" as const },
          },
        ]
      : []),
  ],
  webServer: {
    command: `pnpm exec next start --port ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env["CI"],
    timeout: 120_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
