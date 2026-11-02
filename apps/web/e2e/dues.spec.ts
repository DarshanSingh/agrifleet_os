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

// Milestone 6: dues (udhaar), payments, WhatsApp reminder link, reports, CSV.
// Requires the local Supabase stack.

test.describe.configure({ mode: "serial" });

const owner = newIdentity("duesowner");
const operator = newIdentity("duesop");
let customerUrl = "";

test("owner finishes a job for a customer and sees the due", async ({ page, browser }) => {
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
  await page.getByLabel("Charged per").selectOption({ label: "Acre" });
  await page.getByLabel("Default rate in ₹ (optional)").fill("1200");
  await page.getByRole("button", { name: "Save machine" }).click();
  await expectHeading(page, "Baler 1");

  await page.goto(`/o/${owner.slug}/customers/new`);
  await expectHeading(page, "Add a customer");
  await page.getByLabel("Name", { exact: true }).fill("Ramesh Kumar");
  await page.getByLabel("Mobile number (optional)").fill("98123 45678");
  await page.getByRole("button", { name: "Save customer" }).click();
  await expectHeading(page, "Ramesh Kumar");
  customerUrl = new URL(page.url()).pathname;

  await page.getByRole("link", { name: "Book a job" }).click();
  await expectHeading(page, "Book a job");
  await page.getByLabel("Status").selectOption({ label: "Done" });
  await page.getByLabel("Quantity").fill("2.5");
  await page.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByTestId("job-status")).toHaveText("Done");

  await page.goto(`/o/${owner.slug}/finance/dues`);
  await expect(page.getByTestId("dues-total")).toHaveText("Total due: ₹3,000");
  const remind = page.getByRole("link", { name: "Send reminder on WhatsApp" });
  await expect(remind).toHaveAttribute("href", /^https:\/\/wa\.me\/919812345678\?text=/);
});

test("a payment brings the due down; voiding it brings it back", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(customerUrl);
  await page.getByTestId("customer-account").getByRole("link", { name: "Record payment" }).click();
  await expectHeading(page, "Record a payment");
  await expect(page.getByTestId("payment-due")).toHaveText("Due now: ₹3,000");
  await page.getByLabel("Amount in ₹").fill("1000");
  await page.getByLabel("Received by (optional)").selectOption({ label: "UPI" });
  await page.getByRole("button", { name: "Save payment" }).click();
  await expectHeading(page, "Ramesh Kumar");
  await expect(page.getByTestId("customer-account")).toContainText("₹2,000");

  await page.goto(`/o/${owner.slug}/dashboard`);
  await expect(page.getByTestId("dues-stats")).toContainText("₹2,000");
  await expect(page.getByTestId("dues-stats")).toContainText("₹1,000");

  await page.goto(`/o/${owner.slug}/finance/payments`);
  await expect(page.getByTestId("payments-total")).toHaveText("Received: ₹1,000");
  await page.getByRole("button", { name: /Mark as wrong entry/ }).click();
  await page.getByRole("button", { name: /Yes, it's wrong/ }).click();
  await expect(page.getByText("No payments recorded")).toBeVisible();
  await page.goto(`/o/${owner.slug}/finance/dues`);
  await expect(page.getByTestId("dues-total")).toHaveText("Total due: ₹3,000");
});

test("reports show the machine's work and profit, and download as CSV", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/o/${owner.slug}/reports`);
  await expectHeading(page, "Reports");
  const report = page.getByTestId("machine-report");
  await expect(report).toContainText("Baler 1");
  await expect(report).toContainText("2.5 Acre");
  await expect(page.getByTestId("report-profit")).toHaveText("₹3,000");

  const res = await page.request.get(`/o/${owner.slug}/reports/export?type=jobs&period=thisMonth`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const csv = await res.text();
  expect(csv).toContain("Ramesh Kumar");
  expect(csv).toContain("3000.00");
  expect(csv).not.toContain("9812345678");
});

test("operators can't see dues, reports or downloads", async ({ page }) => {
  await signIn(page, operator);
  await page.goto(`/o/${owner.slug}/finance/dues`);
  await expectNotFound(page);
  await page.goto(`/o/${owner.slug}/reports`);
  await expectNotFound(page);
  const res = await page.request.get(`/o/${owner.slug}/reports/export?type=dues`);
  expect(res.status()).toBe(404);
});
