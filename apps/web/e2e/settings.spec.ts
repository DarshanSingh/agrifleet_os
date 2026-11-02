import { expect, test } from "@playwright/test";
import {
  addMember,
  createBusiness,
  expectHeading,
  expectNotFound,
  newIdentity,
  signIn,
  signUp,
} from "./helpers";

// Business settings and the Operators overview. Requires the local Supabase stack.

test.describe.configure({ mode: "serial" });

const owner = newIdentity("setowner");
const operator = newIdentity("setop");

test("owner renames the business; the web address stays", async ({ page, browser }) => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await signUp(p, operator);
  await expect(p).toHaveURL(/\/onboarding/);
  await ctx.close();

  await signUp(page, owner);
  await createBusiness(page, owner);
  await addMember(operator.email, owner.slug, "operator");

  await page.goto(`/o/${owner.slug}/settings`);
  await expectHeading(page, "Settings");
  await expect(page.getByText(`/o/${owner.slug}`)).toBeVisible();
  const name = page.getByLabel("Business name");
  await expect(name).toHaveValue(owner.business);
  await name.fill("X");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Name must be at least 2 characters.")).toBeVisible();

  await name.fill(`${owner.business} Renamed`);
  await page.getByLabel("Punjab").check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.goto(`/o/${owner.slug}/dashboard`);
  await expectHeading(page, `${owner.business} Renamed`);
  await expect(page.getByText("Punjab")).toBeVisible();
});

test("operators page shows each operator's work and links to their jobs", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/o/${owner.slug}/machines/new`);
  await expectHeading(page, "Add a machine");
  await page.getByLabel("Machine name").fill("Baler 1");
  await page.getByLabel("Charged per").selectOption({ label: "Bale" });
  await page.getByLabel("Default rate in ₹ (optional)").fill("45");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expectHeading(page, "Baler 1");

  await page.goto(`/o/${owner.slug}/jobs/new`);
  await expectHeading(page, "Book a job");
  await page.getByLabel("Farmer's name").fill("Balwan");
  await page.getByLabel("Operator").selectOption({ label: operator.name });
  await page.getByLabel("Status").selectOption({ label: "Done" });
  await page.getByLabel("Quantity").fill("100");
  await page.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByTestId("job-status")).toHaveText("Done");

  await page.goto(`/o/${owner.slug}/jobs/new`);
  await expectHeading(page, "Book a job");
  await page.getByLabel("Farmer's name").fill("Suresh");
  await page.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByTestId("job-status")).toHaveText("Booked");

  await page.goto(`/o/${owner.slug}/operators`);
  await expectHeading(page, "Operators");
  const card = page
    .getByTestId("operator-list")
    .getByRole("listitem")
    .filter({ hasText: operator.name });
  await expect(card).toContainText("100 Bale");
  await expect(card).toContainText("₹4,500");
  await expect(page.getByText("1 open jobs have no operator")).toBeVisible();

  await card.getByRole("link", { name: "View jobs" }).click();
  await expect(page.getByTestId("operator-filter")).toContainText(operator.name);
  await expect(page.getByTestId("job-list")).toContainText("Balwan");
  await expect(page.getByTestId("job-list")).not.toContainText("Suresh");
});

test("operators can't open settings or the operators page", async ({ page }) => {
  await signIn(page, operator);
  await page.goto(`/o/${owner.slug}/settings`);
  await expectNotFound(page);
  await page.goto(`/o/${owner.slug}/operators`);
  await expectNotFound(page);
});
