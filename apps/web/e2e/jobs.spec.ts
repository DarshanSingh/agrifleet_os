import { expect, test } from "@playwright/test";
import { addMember, createBusiness, expectNotFound, newIdentity, signIn, signUp } from "./helpers";

// Milestone 4: customers, booking, operator start/finish, operator logs work.
// Requires the local Supabase stack.

test.describe.configure({ mode: "serial" });

const owner = newIdentity("jobowner");
const operator = newIdentity("jobop");
let jobUrl = "";

test("owner sets up a machine, a customer and an operator", async ({ page, browser }) => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await signUp(p, operator);
  await expect(p).toHaveURL(/\/onboarding/);
  await ctx.close();

  await signUp(page, owner);
  await createBusiness(page, owner);
  await addMember(operator.email, owner.slug, "operator");

  await page.goto(`/o/${owner.slug}/machines/new`);
  await page.getByLabel("Machine name").fill("Baler 1");
  await page.getByLabel("Type").selectOption({ label: "Baler" });
  await page.getByLabel("Charged per").selectOption({ label: "Bale" });
  await page.getByLabel("Default rate in ₹ (optional)").fill("45");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Baler 1");

  await page.goto(`/o/${owner.slug}/customers`);
  await expect(page.getByText("No customers yet")).toBeVisible();
  await page.getByRole("link", { name: "Add customer" }).first().click();
  await page.getByLabel("Name").fill("Ramesh Kumar");
  await page.getByLabel("Mobile number (optional)").fill("12345");
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page.getByText("Enter a 10-digit mobile number, like 98123 45678.")).toBeVisible();
  await page.getByLabel("Mobile number (optional)").fill("98123 45678");
  await page.getByLabel("Village (optional)").fill("Sathan");
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ramesh Kumar");
  await expect(page.getByText("98123 45678")).toBeVisible();

  await page.goto(`/o/${owner.slug}/customers?q=sathan`);
  await expect(page.getByTestId("customer-list")).toContainText("Ramesh Kumar");
});

test("owner books a job for the customer per acre and assigns the operator", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/o/${owner.slug}/customers`);
  await page.getByRole("link", { name: /Ramesh Kumar/ }).click();
  await page.getByRole("link", { name: "Book a job" }).click();
  await expect(page).toHaveURL(/\/jobs\/new\?customer=/);
  await expect(page.getByLabel("Customer")).toHaveValue(/[0-9a-f-]{36}/);

  await page.getByLabel("Operator").selectOption({ label: operator.name });
  await page.getByLabel("Charged per").selectOption({ label: "Acre" });
  await page.getByLabel("Rate in ₹").fill("1200");
  await expect(page.getByTestId("amount-preview")).toHaveText("Amount after quantity is entered");
  await page.getByLabel("Quantity").fill("2.5");
  await expect(page.getByTestId("amount-preview")).toHaveText("Amount: ₹3,000");
  await page.getByLabel("Quantity").fill("");
  await page.getByRole("button", { name: "Save job" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ramesh Kumar");
  await expect(page.getByTestId("job-status")).toHaveText("Booked");
  jobUrl = new URL(page.url()).pathname;
  expect(jobUrl).toMatch(/\/jobs\/[0-9a-f-]{36}$/);
  await expect(page.getByText("₹1,200 / Acre")).toBeVisible();
});

test("operator starts and finishes the job, then logs their own work", async ({ page }) => {
  await signIn(page, operator);
  await page.goto(`/o/${owner.slug}/jobs`);
  await expect(page.getByTestId("job-list")).toContainText("Ramesh Kumar");
  await page.goto(jobUrl);
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
  // Operators don't see prices.
  await expect(page.getByText("₹1,200 / Acre")).toHaveCount(0);

  await page.getByRole("button", { name: "Start job" }).click();
  await expect(page.getByTestId("job-status")).toHaveText("In progress");
  await page.getByRole("button", { name: "Mark done" }).click();
  await page.getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByText("Enter how much work was done.")).toBeVisible();
  await page.getByLabel("Quantity").fill("2.5");
  await page.getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByTestId("job-status")).toHaveText("Done");
  await expect(page.getByText("2.5 Acre")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark done" })).toHaveCount(0);

  await page.goto(`/o/${owner.slug}/jobs/new`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Log work");
  await expect(page.getByLabel("Customer")).toHaveCount(0);
  await expect(page.getByLabel("Rate in ₹")).toHaveCount(0);
  await page.getByLabel("Farmer's name").fill("Balwan");
  await page.getByLabel("Village (optional)").fill("Pillukhera");
  await page.getByLabel("Quantity").fill("120");
  await expect(page.getByTestId("amount-preview")).toHaveText("Amount: ₹5,400");
  await page.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Balwan");
  await expect(page.getByTestId("job-status")).toHaveText("Done");
  await expect(page.getByText("120 Bale")).toBeVisible();

  await page.goto(`/o/${owner.slug}/customers`);
  await expectNotFound(page);
});

test("owner sees the totals and can cancel and reopen", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/o/${owner.slug}/jobs?status=done`);
  await expect(page.getByTestId("jobs-total")).toHaveText("Work done: ₹8,400");
  await expect(page.getByTestId("job-list")).toContainText("Balwan");

  await page.goto(`/o/${owner.slug}/dashboard`);
  await expect(page.getByTestId("job-stats")).toContainText("₹8,400");

  await page.goto(`/o/${owner.slug}/customers`);
  await page.getByRole("link", { name: /Ramesh Kumar/ }).click();
  await expect(page.getByTestId("customer-total")).toHaveText("Work done: ₹3,000");

  await page.goto(jobUrl);
  await page.getByRole("button", { name: "Cancel job" }).click();
  await page.getByRole("button", { name: "Yes, cancel job" }).click();
  await expect(page.getByTestId("job-status")).toHaveText("Cancelled");
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByTestId("job-status")).toHaveText("Booked");
});

test("another business can't open our job", async ({ page }) => {
  const outsider = newIdentity("jobout");
  await signUp(page, outsider);
  await createBusiness(page, outsider);
  await page.goto(jobUrl);
  await expectNotFound(page);
  await page.goto(jobUrl.replace(owner.slug, outsider.slug));
  await expectNotFound(page);
});
