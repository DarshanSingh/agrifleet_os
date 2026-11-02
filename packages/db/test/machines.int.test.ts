/**
 * Machines through the real API (see onboarding.int.test.ts for setup notes).
 * Uses fresh random users and slugs on the LOCAL stack only.
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  addCatalogItem,
  createAgriFleetClient,
  createMachine,
  createOrganization,
  DbError,
  getMachine,
  listCatalog,
  listMachines,
  parsePublicSupabaseEnv,
  setCatalogItemActive,
  updateMachine,
  type AgriFleetClient,
  type Catalog,
} from "../src";

const env = parsePublicSupabaseEnv(
  { url: process.env["SUPABASE_URL"], publishableKey: process.env["SUPABASE_PUBLISHABLE_KEY"] },
  "integration test (set by scripts/db/test-integration.sh)",
);
const RUN = randomUUID().slice(0, 8);

async function owner(label: string) {
  const client: AgriFleetClient = createAgriFleetClient(env, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signUp({
    email: `mach-${RUN}-${label}@example.com`,
    password: `Agri${RUN}9fleet`,
    options: { data: { full_name: `Machine ${label}` } },
  });
  if (error) throw new Error(`sign-up failed: ${error.code ?? "unknown"}`);
  const org = await createOrganization(client, {
    name: `Machines ${label} ${RUN}`,
    slug: `mach-${label}-${RUN}`,
    stateCode: "HR",
    defaultLocale: "en",
  });
  return { client, orgId: org.id };
}

async function code(p: Promise<unknown>) {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(DbError);
  return (e as DbError).code;
}

describe("machines (integration)", () => {
  let a: Awaited<ReturnType<typeof owner>>;
  let b: Awaited<ReturnType<typeof owner>>;
  let catalog: Catalog;

  beforeAll(async () => {
    a = await owner("a");
    b = await owner("b");
    catalog = await listCatalog(a.client, a.orgId);
  });

  const id = (list: Catalog["categories"], c: string) => {
    const found = list.find((i) => i.code === c);
    if (!found) throw new Error(`missing ${c}`);
    return found.id;
  };

  it("a new business has the built-in types and units", () => {
    expect(catalog.categories.map((c) => c.code)).toContain("baler");
    expect(catalog.units.map((u) => u.code)).toEqual(
      expect.arrayContaining(["acre", "hour", "bale", "trip", "day", "tonne"]),
    );
  });

  it("creates, reads and updates a machine with the rate in paise", async () => {
    const m = await createMachine(a.client, a.orgId, {
      name: " Baler  1 ",
      categoryId: id(catalog.categories, "baler"),
      registrationNo: "hr-56 a 1234",
      defaultUnitId: id(catalog.units, "bale"),
      defaultRate: "45.50",
    });
    expect(m).toMatchObject({
      name: "Baler 1",
      registrationNo: "HR56A1234",
      defaultRatePaise: 4550,
      status: "active",
    });

    const updated = await updateMachine(a.client, a.orgId, m.id, {
      name: "Baler 1",
      categoryId: m.categoryId,
      status: "in_repair",
    });
    expect(updated).toMatchObject({
      status: "in_repair",
      defaultRatePaise: null,
      defaultUnitId: null,
    });
    expect((await listMachines(a.client, a.orgId)).map((x) => x.name)).toEqual(["Baler 1"]);

    expect(
      await code(createMachine(a.client, a.orgId, { name: "BALER 1", categoryId: m.categoryId })),
    ).toBe("duplicate");
    expect(
      await code(createMachine(a.client, a.orgId, { name: "R", categoryId: m.categoryId })),
    ).toBe("invalid_input");

    // Another business: can't see, can't edit, can't use our category.
    expect(await getMachine(b.client, a.orgId, m.id)).toBeNull();
    expect(
      await code(
        updateMachine(b.client, a.orgId, m.id, { name: "Hijack", categoryId: m.categoryId }),
      ),
    ).toBe("not_found");
    expect(
      await code(createMachine(b.client, b.orgId, { name: "Borrowed", categoryId: m.categoryId })),
    ).toBe("invalid_input");
  });

  it("adds custom units and hides them", async () => {
    const killa = await addCatalogItem(a.client, a.orgId, "unit", "  Killa ");
    expect(killa).toMatchObject({ code: null, name: "Killa", active: true });
    expect(await code(addCatalogItem(a.client, a.orgId, "unit", "killa"))).toBe("duplicate");
    await setCatalogItemActive(a.client, a.orgId, "unit", killa.id, false);
    const after = await listCatalog(a.client, a.orgId);
    expect(after.units.find((u) => u.id === killa.id)?.active).toBe(false);
    expect(await code(setCatalogItemActive(b.client, a.orgId, "unit", killa.id, true))).toBe(
      "not_found",
    );
  });
});
