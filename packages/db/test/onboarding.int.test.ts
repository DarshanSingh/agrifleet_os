/**
 * Integration test against a live local Supabase (Auth + PostgREST + Postgres).
 * Run with: pnpm db:test:integration   (after pnpm db:start)
 *
 * Proves end-to-end connectivity through the real API with the publishable key:
 * sign-up -> profile -> create organization -> memberships, and that a second
 * user and an anonymous client are blocked by RLS and grants.
 *
 * Each run uses fresh random emails and slugs. Created users stay in the LOCAL
 * database until `pnpm db:reset`; nothing here can reach a cloud project unless
 * you point SUPABASE_URL at one, so don't.
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  createAgriFleetClient,
  createOrganization,
  DbError,
  listMyMemberships,
  parsePublicSupabaseEnv,
  type AgriFleetClient,
  type Organization,
} from "../src";

const env = parsePublicSupabaseEnv(
  { url: process.env["SUPABASE_URL"], publishableKey: process.env["SUPABASE_PUBLISHABLE_KEY"] },
  "integration test (set by scripts/db/test-integration.sh)",
);

const RUN = randomUUID().slice(0, 8);
const PASSWORD = `Agri${RUN}9fleet`;

const newClient = (): AgriFleetClient =>
  createAgriFleetClient(env, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

async function signUp(label: string): Promise<{ client: AgriFleetClient; userId: string }> {
  const client = newClient();
  const { data, error } = await client.auth.signUp({
    email: `int-${RUN}-${label}@example.com`,
    password: PASSWORD,
    options: { data: { full_name: `Integration ${label.toUpperCase()}`, preferred_locale: "hi" } },
  });
  if (error) throw new Error(`sign-up ${label} failed: ${error.code ?? error.status ?? "unknown"}`);
  if (!data.session || !data.user) {
    throw new Error(
      "Sign-up returned no session. Local email confirmations must be off in supabase/config.toml " +
        "([auth.email] enable_confirmations = false), then run: pnpm db:stop && pnpm db:start",
    );
  }
  return { client, userId: data.user.id };
}

async function expectDbError(promise: Promise<unknown>, code: DbError["code"]) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(DbError);
  expect((err as DbError).code).toBe(code);
}

describe("onboarding through the live API", () => {
  let a: { client: AgriFleetClient; userId: string };
  let b: { client: AgriFleetClient; userId: string };
  let orgA: Organization;
  const slugA = `int-${RUN}-a`;

  beforeAll(async () => {
    a = await signUp("a");
    b = await signUp("b");
  });

  it("creates a profile automatically on sign-up", async () => {
    const { data, error } = await a.client
      .from("profiles")
      .select("id, full_name, preferred_locale")
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ id: a.userId, full_name: "Integration A", preferred_locale: "hi" });
  });

  it("lets a signed-in user create an organization and become its owner", async () => {
    orgA = await createOrganization(a.client, {
      name: `Integration Balers ${RUN}`,
      slug: slugA,
      stateCode: "hr",
      district: "Jind",
    });
    expect(orgA).toMatchObject({
      slug: slugA,
      stateCode: "HR",
      district: "Jind",
      status: "active",
    });

    const memberships = await listMyMemberships(a.client);
    expect(memberships).toEqual([
      expect.objectContaining({ organizationId: orgA.id, slug: slugA, role: "owner" }),
    ]);
  });

  it("generates a slug when none is given", async () => {
    const org = await createOrganization(a.client, { name: `Auto Slug ${RUN}` });
    expect(org.slug).toBe(`auto-slug-${RUN}`);
  });

  it("hides the first tenant from a second user", async () => {
    expect(await listMyMemberships(b.client)).toEqual([]);

    const read = await b.client.from("organizations").select("id").eq("id", orgA.id);
    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);

    const write = await b.client
      .from("organizations")
      .update({ name: "Taken Over" })
      .eq("id", orgA.id)
      .select("id");
    expect(write.error).toBeNull();
    expect(write.data).toEqual([]);

    const members = await b.client
      .from("organization_members")
      .select("id")
      .eq("organization_id", orgA.id);
    expect(members.data).toEqual([]);
  });

  it("refuses direct membership inserts from clients", async () => {
    const { error } = await b.client
      .from("organization_members")
      .insert({ organization_id: orgA.id, user_id: b.userId, role: "owner" });
    expect(error?.code).toBe("42501");
  });

  it("reports a taken slug as slug_taken", async () => {
    await expectDbError(
      createOrganization(b.client, { name: "Copycat", slug: slugA }),
      "slug_taken",
    );
  });

  it("rejects invalid input before calling the API", async () => {
    await expectDbError(createOrganization(b.client, { name: "A" }), "invalid_input");
  });

  it("blocks an anonymous client", async () => {
    const anon = newClient();
    await expectDbError(createOrganization(anon, { name: "Anon Co" }), "forbidden");
    const read = await anon.from("organizations").select("id");
    expect(read.error?.code).toBe("42501");
  });
});
