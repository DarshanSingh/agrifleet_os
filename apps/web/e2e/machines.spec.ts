import { expect, test } from "@playwright/test";
import { addMember, createBusiness, expectNotFound, newIdentity, signIn, signUp } from "./helpers";

// Milestone 3: machines, types and billing units. Requires the local Supabase stack.

test.describe.configure({ mode: "serial" });

const owner = newIdentity("machowner");
const operator = newIdentity("machop");
let machineUrl = "";

test("owner sees the empty state and validation errors", async ({ page }) => {
  await signUp(page, owner);
  await createBusiness(page, owner);
  await expect(page.getByText("Your fleet starts here")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .first()
    .getByRole("link", { name: /^Machines/ })
    .click();
  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/machines$`));
  await expect(page.getByText("No machines yet")).toBeVisible();

  await page.getByRole("link", { name: "Add machine" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add a machine");
  await page.getByLabel("Machine name").fill("B");
  await page.getByLabel("Default rate in ₹ (optional)").fill("45");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expect(page.getByText("Name must be at least 2 characters.")).toBeVisible();

  await page.getByLabel("Machine name").fill("Rake 9");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expect(page.getByText("Choose what the rate is charged per.")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/machines/new$`));
});

test("owner adds a baler charged per bale", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/o/${owner.slug}/machines/new`);
  await page.getByLabel("Machine name").fill("Baler 1");
  await page.getByLabel("Type").selectOption({ label: "Baler" });
  await page.getByLabel("Charged per").selectOption({ label: "Bale" });
  await page.getByLabel("Default rate in ₹ (optional)").fill("45");
  await page.getByLabel("Registration number (optional)").fill("hr 56 a 1234");
  await page.getByRole("button", { name: "Save machine" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Baler 1");
  machineUrl = new URL(page.url()).pathname;
  expect(machineUrl).toMatch(/\/machines\/[0-9a-f-]{36}$/);
  await expect(page.getByText("₹45 per Bale")).toBeVisible();
  await expect(page.getByText("HR56A1234")).toBeVisible();

  // Same name again (any case) is refused.
  await page.goto(`/o/${owner.slug}/machines/new`);
  await page.getByLabel("Machine name").fill("baler 1");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expect(page.getByText("Something with that name or number already exists.")).toBeVisible();

  await page.goto(`/o/${owner.slug}/dashboard`);
  const stats = page.getByTestId("machine-stats");
  await expect(stats).toContainText("Total");
  await expect(stats).toContainText("1");
});

test("owner adds a custom unit, uses it, and marks the machine in repair", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/o/${owner.slug}/machines/catalog`);
  await page.getByLabel("New billing unit").fill("Killa");
  await page.getByRole("button", { name: "Add" }).last().click();
  await expect(page.getByText("Killa")).toBeVisible();
  await page.getByRole("button", { name: "Hide: Tonne" }).click();
  await expect(page.getByRole("button", { name: "Show: Tonne" })).toBeVisible();

  await page.goto(`${machineUrl}/edit`);
  const unit = page.getByLabel("Charged per");
  await expect(unit.locator("option", { hasText: "Tonne" })).toHaveCount(0);
  await unit.selectOption({ label: "Killa" });
  await page.getByLabel("Default rate in ₹ (optional)").fill("1,200.50");
  await page.getByLabel("Status").selectOption({ label: "In repair" });
  await page.getByRole("button", { name: "Save machine" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Baler 1");
  await expect(page.getByText("₹1,200.50 per Killa")).toBeVisible();
  await expect(page.getByText("In repair")).toBeVisible();
});

test("an operator can view machines but not change them", async ({ page, browser }) => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await signUp(p, operator);
  await ctx.close();
  await addMember(operator.email, owner.slug, "operator");

  await signIn(page, operator);
  await page.goto(`/o/${owner.slug}/machines`);
  await expect(page.getByTestId("machine-list")).toContainText("Baler 1");
  await expect(page.getByRole("link", { name: "Add machine" })).toHaveCount(0);

  await page.goto(machineUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Baler 1");
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
  await expect(
    page.getByText("Only the owner, admins and fleet managers can change machines."),
  ).toBeVisible();

  for (const path of [
    `${machineUrl}/edit`,
    `/o/${owner.slug}/machines/new`,
    `/o/${owner.slug}/machines/catalog`,
  ]) {
    await page.goto(path);
    await expectNotFound(page);
  }
});

test("another business cannot open our machine", async ({ page }) => {
  const outsider = newIdentity("machout");
  await signUp(page, outsider);
  await createBusiness(page, outsider);
  await page.goto(machineUrl.replace(owner.slug, outsider.slug));
  await expectNotFound(page);
  await page.goto(machineUrl);
  await expectNotFound(page);
});
