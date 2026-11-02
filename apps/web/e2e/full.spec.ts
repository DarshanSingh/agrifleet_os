import { expect, test } from "@playwright/test";
import {
  addMember,
  createBusiness,
  expectNotFound,
  newIdentity,
  signIn,
  signOut,
  signUp,
} from "./helpers";

// Requires the local Supabase stack (pnpm e2e sets E2E_DB_URL and the app env).

test.describe.configure({ mode: "serial" });

const owner = newIdentity("owner");

test("sign up -> create business -> dashboard -> sign out -> sign in returns to it", async ({
  page,
}) => {
  await signUp(page, owner);
  await createBusiness(page, owner);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(owner.business);
  await expect(page.getByText("Your role: Owner")).toBeVisible();
  await expect(page.getByText("Jind")).toBeVisible();
  await expect(page.getByText("₹ INR")).toBeVisible();
  // No invented numbers on an empty fleet.
  await expect(page.getByText("Your fleet starts here")).toBeVisible();

  const dashboard = page.url();
  await signOut(page);

  await page.goto(dashboard);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(dashboard);
});

test("wrong password shows a clear error and no session", async ({ page }) => {
  await signIn(page, { ...owner, password: "WrongPass123" }, "/login", false);
  await expect(page.getByText("That email and password don't match. Try again.")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("owner sees every module; planned ones are marked Soon", async ({ page }) => {
  await signIn(page, owner);
  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/dashboard$`));
  const nav = page.getByRole("navigation", { name: "Main navigation" }).first();
  for (const item of [
    "Dashboard",
    "Jobs",
    "Machines",
    "Diesel",
    "Maintenance",
    "Customers",
    "Operators",
    "Finance",
    "Reports",
    "Team",
    "Settings",
  ]) {
    await expect(nav.getByRole("link", { name: new RegExp(item) })).toBeVisible();
  }
  await nav.getByRole("link", { name: /Finance/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Finance is coming soon");
});

test("operator sees only field work and cannot open finance by URL", async ({ page, browser }) => {
  const operator = newIdentity("operator");
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await signUp(p, operator);
  await expect(p).toHaveURL(/\/onboarding/);
  await ctx.close();
  await addMember(operator.email, owner.slug, "operator");

  await signIn(page, operator);
  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/dashboard$`));
  await expect(page.getByText("Your role: Operator")).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main navigation" }).first();
  for (const visible of ["Dashboard", "Jobs", "Machines", "Diesel", "Maintenance"]) {
    await expect(nav.getByRole("link", { name: new RegExp(visible) })).toBeVisible();
  }
  for (const hidden of ["Finance", "Reports", "Customers", "Operators", "Team", "Settings"]) {
    await expect(nav.getByRole("link", { name: new RegExp(hidden) })).toHaveCount(0);
  }

  await page.goto(`/o/${owner.slug}/finance`);
  await expectNotFound(page);
  await expect(page.getByText("Finance is coming soon")).toHaveCount(0);
});

test("accountant sees money screens but not staff or settings", async ({ page, browser }) => {
  const accountant = newIdentity("acct");
  const ctx = await browser.newContext();
  await signUp(await ctx.newPage(), accountant);
  await ctx.close();
  await addMember(accountant.email, owner.slug, "accountant");

  await signIn(page, accountant);
  const nav = page.getByRole("navigation", { name: "Main navigation" }).first();
  await expect(nav.getByRole("link", { name: /Finance/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /Settings/ })).toHaveCount(0);
  await page.goto(`/o/${owner.slug}/settings`);
  await expectNotFound(page);
  await page.goto(`/o/${owner.slug}/finance`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Finance is coming soon");
});

test("another business's URL is a 404, not a leak", async ({ page }) => {
  const outsider = newIdentity("outsider");
  await signUp(page, outsider);
  await createBusiness(page, outsider);

  await page.goto(`/o/${owner.slug}/dashboard`);
  await expectNotFound(page);
  await expect(page.getByText(owner.business)).toHaveCount(0);
});

test("the switcher moves between businesses and remembers the last one", async ({ page }) => {
  const second = newIdentity("second");
  await signIn(page, owner);
  await page.goto(`/onboarding?from=${owner.slug}`);
  await page.getByLabel("Business name").fill(second.business);
  await page.getByLabel("Web address (optional)").fill(second.slug);
  await page.getByRole("button", { name: "Create business" }).click();
  await expect(page).toHaveURL(new RegExp(`/o/${second.slug}/dashboard$`));

  await page.getByLabel("Switch business").click();
  await page.getByRole("link", { name: new RegExp(owner.business) }).click();
  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/dashboard$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(owner.business);
  await page.waitForLoadState("networkidle");

  await page.goto("/");
  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/dashboard$`));
});

test("a login link pointing at another site stays on AgriFleet", async ({ page }) => {
  await signIn(page, owner, "/login?next=https://evil.example/steal");
  await expect(page).toHaveURL(/localhost:\d+\/o\//);
});

test("a taken web address is reported on the field", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/onboarding?from=${owner.slug}`);
  await page.getByLabel("Business name").fill("Copy Balers");
  await page.getByLabel("Web address (optional)").fill(owner.slug);
  await page.getByRole("button", { name: "Create business" }).click();
  await expect(page.getByText("That web address is taken. Try another.")).toBeVisible();
});
