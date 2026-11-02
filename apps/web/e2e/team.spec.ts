import { expect, test } from "@playwright/test";
import { createBusiness, fillSignUp, newIdentity, signIn, signUp } from "./helpers";

// Milestone 2: invite by link -> join -> manage. Requires the local Supabase stack.

test.describe.configure({ mode: "serial" });

const owner = newIdentity("teamowner");
const operator = newIdentity("teamop");
let inviteLink = "";

test("owner creates a one-time invite link for an operator", async ({ page }) => {
  await signUp(page, owner);
  await createBusiness(page, owner);

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .first()
    .getByRole("link", { name: /^Team/ })
    .click();
  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/settings/members$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Team");
  await expect(page.getByText("(You)")).toBeVisible();

  await page.getByLabel("Operator").check();
  await page.getByLabel("Who is it for? (optional)").fill("E2E baler driver");
  await page.getByRole("button", { name: "Create invite link" }).click();

  await expect(page.getByText("Invite link ready")).toBeVisible();
  inviteLink = await page.getByTestId("invite-link").inputValue();
  expect(inviteLink).toMatch(/\/join\/[0-9a-f]{64}$/);
  const share = page.getByRole("link", { name: "Share on WhatsApp" });
  await expect(share).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);

  await page.reload();
  await expect(page.getByText("E2E baler driver")).toBeVisible();
});

test("a new person signs up from the link and joins as operator", async ({ page }) => {
  const path = new URL(inviteLink).pathname;
  await page.goto(path);
  await expect(page).toHaveURL(/\/login\?next=%2Fjoin%2F/);

  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/signup\?next=%2Fjoin%2F/);
  await fillSignUp(page, operator);

  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(
    page.getByText(`You've been invited to join ${owner.business} as Operator.`),
  ).toBeVisible();
  await page.getByRole("button", { name: `Join ${owner.business}` }).click();

  await expect(page).toHaveURL(new RegExp(`/o/${owner.slug}/dashboard$`));
  await expect(page.getByText("Your role: Operator")).toBeVisible();
  // Operators don't manage people, so Team isn't in their menu.
  const nav = page.getByRole("navigation", { name: "Main navigation" }).first();
  await expect(nav.getByRole("link", { name: /^Team/ })).toHaveCount(0);

  await page.goto(path);
  await expect(page.getByText("This invite link has already been used.")).toBeVisible();
});

test("owner changes the role, suspends and removes the member", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/o/${owner.slug}/settings/members`);
  const row = page.getByRole("listitem").filter({ hasText: operator.name });
  await expect(row).toBeVisible();

  const roleSelect = row.getByLabel(/Change role/);
  await roleSelect.selectOption("fleet_manager");
  await expect(roleSelect).toHaveValue("fleet_manager");
  await page.reload();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: operator.name })
      .getByLabel(/Change role/),
  ).toHaveValue("fleet_manager");

  await page
    .getByRole("listitem")
    .filter({ hasText: operator.name })
    .getByRole("button", { name: "Suspend" })
    .click();
  await expect(
    page.getByRole("listitem").filter({ hasText: operator.name }).getByText("Suspended"),
  ).toBeVisible();

  const current = page.getByRole("listitem").filter({ hasText: operator.name });
  await current.getByRole("button", { name: "Remove" }).click();
  await current.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: operator.name })).toHaveCount(0);
});

test("the removed member no longer reaches the business", async ({ page }) => {
  await signIn(page, operator);
  await expect(page).toHaveURL(/\/onboarding/);
  await page.goto(`/o/${owner.slug}/dashboard`);
  await expect(page.getByText("Page not found")).toBeVisible();
});

test("an invalid invite link explains itself", async ({ page }) => {
  await signIn(page, owner);
  await page.goto(`/join/${"0".repeat(64)}`);
  await expect(page.getByText("This invite link isn't valid.")).toBeVisible();
});
