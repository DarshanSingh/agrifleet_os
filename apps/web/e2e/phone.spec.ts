import { expect, test } from "@playwright/test";
import { addMember, createBusiness, newIdentity, signUp } from "./helpers";

// Phone layout (Pixel 7). Requires the local Supabase stack.

test("Hindi sign-up and onboarding on a phone, with a 5-slot bottom bar", async ({ page }) => {
  const owner = newIdentity("phone");
  await signUp(page, owner, "हिंदी");
  // The chosen language sticks after sign-up.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("अपना बिज़नेस सेट करें");
  await createBusiness(page, owner);

  const bottom = page.getByRole("navigation", { name: "मुख्य नेविगेशन" }).last();
  await expect(bottom).toBeVisible();
  await expect(bottom.getByRole("link")).toHaveCount(5);
  await expect(bottom.getByRole("link", { name: "और" })).toBeVisible();

  await bottom.getByRole("link", { name: "और" }).click();
  await expect(page.getByRole("link", { name: /सेटिंग्स/ })).toBeVisible();
});

test("an operator's phone menu fits without a More tab", async ({ page, browser }) => {
  const owner = newIdentity("phoneowner");
  const operator = newIdentity("phoneop");
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await signUp(p, owner);
  await createBusiness(p, owner);
  await ctx.close();

  await signUp(page, operator);
  await expect(page).toHaveURL(/\/onboarding/);
  await addMember(operator.email, owner.slug, "operator");
  await page.goto("/");

  const bottom = page.getByRole("navigation", { name: "Main navigation" }).last();
  await expect(bottom.getByRole("link")).toHaveCount(5);
  await expect(bottom.getByRole("link", { name: "More" })).toHaveCount(0);
  await expect(bottom.getByRole("link", { name: "Diesel" })).toBeVisible();
});
