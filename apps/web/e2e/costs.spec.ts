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

// Milestone 5: diesel, breakdowns -> machine status, repairs cost, expenses,
// per-machine profit, voiding. Requires the local Supabase stack.

test.describe.configure({ mode: "serial" });

const owner = newIdentity("costowner");
const operator = newIdentity("costop");
let machineUrl = "";

test("owner adds a machine; an operator joins", async ({ page, browser }) => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await signUp(p, operator);
  await expect(p).toHaveURL(/\/onboarding/);
  await ctx.close();

  await signUp(page, owner);
  await createBusiness(page, owner);
  await addMember(operator.email, owner.slug, "operator");

  await page.goto(`/o/${owner.slug}/machines/new`);
  await expectHeading(page, "Add a machine");
  await page.getByLabel("Machine name").fill("Baler 1");
  await page.getByLabel("Type").selectOption({ label: "Baler" });
  await page.getByRole("button", { name: "Save machine" }).click();
  await expectHeading(page, "Baler 1");
  machineUrl = new URL(page.url()).pathname;
});

test("operator adds diesel and reports a breakdown", async ({ page }) => {
  await signIn(page, operator);
  await page.goto(`/o/${owner.slug}/fuel/new`);
  await expectHeading(page, "Add diesel");
  await page.getByLabel("Litres").fill("40");
  await page.getByLabel("Amount paid in ₹ (optional)").fill("3600");
  await expect(page.getByText("₹90 per litre")).toBeVisible();
  await page.getByRole("button", { name: "Save diesel" }).click();
  await expectHeading(page, "Diesel");
  await expect(page.getByTestId("fuel-list")).toContainText("Baler 1 · 40 L");
  // Operators don't see money.
  await expect(page.getByTestId("fuel-list")).not.toContainText("₹3,600");

  await page.goto(`/o/${owner.slug}/maintenance/new`);
  await expectHeading(page, "Report a breakdown");
  await expect(page.getByLabel("Cost in ₹ (optional)")).toHaveCount(0);
  await page.getByLabel("What's wrong or what was done").fill("Knotter not tying");
  await page.getByRole("button", { name: "Report breakdown" }).click();
  await expectHeading(page, "Baler 1");
  await expect(page.getByTestId("maintenance-status")).toHaveText("Open");

  await page.goto(`/o/${owner.slug}/finance`);
  await expectNotFound(page);
});

test("owner sees the machine in repair, fixes it with a cost, and adds an expense", async ({
  page,
}) => {
  await signIn(page, owner);
  await page.goto(machineUrl);
  await expect(page.getByText("In repair", { exact: true })).toBeVisible();

  await page.goto(`/o/${owner.slug}/maintenance`);
  await page.getByTestId("maintenance-list").getByRole("link").first().click();
  await expectHeading(page, "Baler 1");
  await page.getByRole("link", { name: "Update" }).click();
  await expectHeading(page, "Update record");
  await page.getByLabel("Status").selectOption({ label: "Fixed" });
  await page.getByLabel("Cost in ₹ (optional)").fill("2500");
  await page.getByLabel("Workshop or mechanic (optional)").fill("Jind workshop");
  await page.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByTestId("maintenance-status")).toHaveText("Fixed");

  await page.goto(machineUrl);
  await expect(page.getByText("Working", { exact: true })).toBeVisible();

  await page.goto(`/o/${owner.slug}/finance/new`);
  await expectHeading(page, "Add an expense");
  await page.getByLabel("Expense head").selectOption({ label: "Labour / wages" });
  await page.getByLabel("Amount in ₹").fill("5000");
  await page.getByLabel("Machine (optional)").selectOption({ label: "Baler 1" });
  await page.getByLabel("Paid by (optional)").selectOption({ label: "Cash" });
  await page.getByRole("button", { name: "Save expense" }).click();
  await expectHeading(page, "Expenses");
  await expect(page.getByTestId("expenses-total")).toHaveText("Total: ₹5,000");
});

test("profit per machine and on the dashboard, and a wrong diesel entry is voided", async ({
  page,
}) => {
  await signIn(page, owner);
  await page.goto(machineUrl);
  const card = page.getByTestId("machine-costs");
  await expect(card).toContainText("− ₹3,600");
  await expect(card).toContainText("− ₹2,500");
  await expect(card).toContainText("− ₹5,000");
  await expect(page.getByTestId("machine-costs-profit")).toHaveText("₹11,100");
  await expect(card).toContainText("Loss");

  await page.goto(`/o/${owner.slug}/fuel`);
  await expect(page.getByTestId("fuel-total")).toHaveText("40 L · ₹3,600");
  await page.getByRole("button", { name: /Mark as wrong entry/ }).click();
  await page.getByRole("button", { name: /Yes, it's wrong/ }).click();
  await expect(page.getByText("No diesel entries")).toBeVisible();
  await page.getByRole("link", { name: "Show wrong entries" }).click();
  await expect(page.getByText("Wrong entry, not counted")).toBeVisible();

  await page.goto(`/o/${owner.slug}/dashboard`);
  await expect(page.getByTestId("dashboard-costs-profit")).toHaveText("₹7,500");
});
