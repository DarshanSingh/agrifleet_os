import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";

/** Unique, obviously-fake identities per test run. Local database only. */
export function newIdentity(label: string) {
  const id = randomUUID().slice(0, 8);
  return {
    name: `E2E ${label} ${id}`,
    email: `e2e-${label}-${id}@example.com`,
    password: `Fleet${id}9x`,
    business: `E2E Balers ${id}`,
    slug: `e2e-balers-${id}`,
  };
}

export type Identity = ReturnType<typeof newIdentity>;

export async function signUp(page: Page, who: Identity, language: "English" | "हिंदी" = "English") {
  await page.goto("/signup");
  await fillSignUp(page, who, language);
}

/** Fill and submit the sign-up form on the current page (keeps any ?next=). */
export async function fillSignUp(
  page: Page,
  who: Identity,
  language: "English" | "हिंदी" = "English",
) {
  await page.getByLabel(/Full name|पूरा नाम/).fill(who.name);
  await page.getByLabel(/^Email$|^ईमेल$/).fill(who.email);
  await page.getByLabel(/^Password$|^पासवर्ड$/).fill(who.password);
  await page.getByLabel(language).check();
  await page.getByRole("button", { name: /Create account|खाता बनाएँ/ }).click();
}

/**
 * Sign in through the form. By default waits until the app has left /login,
 * so the next navigation can't race the post-login redirect.
 */
export async function signIn(page: Page, who: Identity, path = "/login", expectSuccess = true) {
  await page.goto(path);
  await page.getByLabel(/^Email$|^ईमेल$/).fill(who.email);
  await page.getByLabel(/^Password$|^पासवर्ड$/).fill(who.password);
  await page.getByRole("button", { name: /^Sign in$|^लॉग इन करें$/ }).click();
  if (expectSuccess) await expect(page).not.toHaveURL(/\/login(\?|$)/, { timeout: 20_000 });
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: /Sign out|लॉग आउट/ }).click();
  await expect(page).toHaveURL(/\/login$/);
}

export async function createBusiness(page: Page, who: Identity) {
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel(/Business name|बिज़नेस का नाम/).fill(who.business);
  await page.getByLabel(/District|ज़िला/).fill("Jind");
  await page.getByLabel(/Web address|वेब पता/).fill(who.slug);
  await page.getByRole("button", { name: /Create business|बिज़नेस बनाएँ/ }).click();
  await expect(page).toHaveURL(new RegExp(`/o/${who.slug}/dashboard$`));
}

/**
 * Direct SQL for test setup that has no UI yet (adding staff arrives with
 * Module 2). Refuses anything but a local database.
 */
export async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const url = process.env["E2E_DB_URL"];
  if (!url || !/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error("E2E_DB_URL must point at the local Supabase database");
  }
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

export async function addMember(email: string, slug: string, role: string) {
  await withDb(async (db) => {
    const res = await db.query(
      `insert into public.organization_members (organization_id, user_id, role)
       select o.id, u.id, $3 from public.organizations o, auth.users u
       where o.slug = $1 and u.email = $2`,
      [slug, email, role],
    );
    if (res.rowCount !== 1) throw new Error(`could not add ${role} to ${slug}`);
  });
}

/**
 * Pages under the signed-in shell stream (they have a loading skeleton), so
 * Next.js keeps HTTP 200 even when it renders not-found. Assert what the user
 * sees: the 404 screen and none of the business's content.
 */
export async function expectNotFound(page: Page) {
  await expect(page.getByText("Page not found")).toBeVisible();
}

/**
 * Wait for the page's h1. On failure, the error includes the page's visible
 * text (alerts, field errors), because CI artifacts aren't always reachable.
 */
export async function expectHeading(page: Page, text: string) {
  try {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(text);
  } catch (e) {
    const body = await page
      .locator("main")
      .first()
      .innerText()
      .catch(() => "(no main)");
    throw new Error(`Expected h1 "${text}" at ${page.url()}. Page text:\n${body.slice(0, 1500)}`, {
      cause: e,
    });
  }
}
