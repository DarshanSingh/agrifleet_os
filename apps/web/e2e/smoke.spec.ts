import { expect, test } from "@playwright/test";

// No database required: these run anywhere, including without Supabase.

test("signed-out visitors are sent to login, remembering where they were going", async ({
  page,
}) => {
  await page.goto("/o/some-business/jobs?page=2");
  await expect(page).toHaveURL(/\/login\?next=%2Fo%2Fsome-business%2Fjobs%3Fpage%3D2$/);
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/login");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["x-powered-by"]).toBeUndefined();
});

test("Hindi browsers get Hindi, and the toggle switches language", async ({ browser }) => {
  const ctx = await browser.newContext({
    locale: "hi-IN",
    extraHTTPHeaders: { "Accept-Language": "hi-IN" },
  });
  const page = await ctx.newPage();
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("लॉग इन करें");

  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await ctx.close();
});

test("forms validate on the client in the user's language", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Password", { exact: true }).fill("onlyletters");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use both letters and numbers")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveAttribute("aria-invalid", "true");
});

test("unknown public pages show the bilingual 404", async ({ page }) => {
  // Signed-out visitors to unknown private paths are sent to /login instead (see first test).
  const res = await page.goto("/auth/does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("यह पेज नहीं मिला")).toBeVisible();
});
