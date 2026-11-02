/**
 * Diesel, maintenance and expenses through the real API. LOCAL stack only.
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvitation,
  createAgriFleetClient,
  createExpense,
  createFuel,
  createInvitation,
  createMachine,
  createMaintenance,
  createOrganization,
  DbError,
  getMachine,
  listCatalog,
  listExpenseCategories,
  listExpenses,
  listFuel,
  parsePublicSupabaseEnv,
  updateMaintenance,
  voidFuel,
  type AgriFleetClient,
} from "../src";

const env = parsePublicSupabaseEnv(
  { url: process.env["SUPABASE_URL"], publishableKey: process.env["SUPABASE_PUBLISHABLE_KEY"] },
  "integration test (set by scripts/db/test-integration.sh)",
);
const RUN = randomUUID().slice(0, 8);

async function user(label: string): Promise<{ client: AgriFleetClient; id: string }> {
  const client = createAgriFleetClient(env, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.signUp({
    email: `cost-${RUN}-${label}@example.com`,
    password: `Agri${RUN}9fleet`,
    options: { data: { full_name: `Cost ${label}` } },
  });
  if (error || !data.user) throw new Error(`sign-up failed: ${error?.code ?? "unknown"}`);
  return { client, id: data.user.id };
}

async function code(p: Promise<unknown>) {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(DbError);
  return (e as DbError).code;
}

describe("diesel, maintenance and expenses (integration)", () => {
  let owner: Awaited<ReturnType<typeof user>>;
  let op: Awaited<ReturnType<typeof user>>;
  let orgId = "";
  let machineId = "";

  beforeAll(async () => {
    owner = await user("owner");
    op = await user("op");
    orgId = (
      await createOrganization(owner.client, {
        name: `Cost ${RUN}`,
        slug: `cost-${RUN}`,
        stateCode: "HR",
        defaultLocale: "en",
      })
    ).id;
    const catalog = await listCatalog(owner.client, orgId);
    machineId = (
      await createMachine(owner.client, orgId, {
        name: "Tractor 1",
        categoryId: catalog.categories.find((c) => c.code === "tractor")?.id ?? "",
      })
    ).id;
    const invite = await createInvitation(owner.client, orgId, { role: "operator" });
    await acceptInvitation(op.client, invite.token);
  });

  it("operator diesel syncs once; owner can void it", async () => {
    const values = {
      id: randomUUID(),
      clientCreatedAt: new Date().toISOString(),
      machineId,
      operatorId: op.id,
      filledOn: "2026-11-02",
      litres: "40",
      amount: "3600",
    };
    const a = await createFuel(op.client, orgId, values);
    const b = await createFuel(op.client, orgId, values);
    expect(b.id).toBe(a.id);
    expect(a).toMatchObject({ litres: 40, amountPaise: 360000 });
    expect(
      await code(
        createFuel(op.client, orgId, { ...values, id: randomUUID(), operatorId: owner.id }),
      ),
    ).toBe("forbidden");
    await voidFuel(owner.client, orgId, a.id);
    expect(await listFuel(owner.client, orgId)).toHaveLength(0);
    expect(await listFuel(owner.client, orgId, { includeVoided: true })).toHaveLength(1);
  });

  it("a reported breakdown puts the machine in repair until it is fixed", async () => {
    const r = await createMaintenance(op.client, orgId, {
      machineId,
      reportedOn: "2026-11-02",
      description: "Clutch slipping",
    });
    expect((await getMachine(owner.client, orgId, machineId))?.status).toBe("in_repair");
    expect(
      await code(
        createMaintenance(op.client, orgId, {
          machineId,
          reportedOn: "2026-11-02",
          description: "x9",
          cost: "100",
        }),
      ),
    ).toBe("forbidden");
    const fixed = await updateMaintenance(owner.client, orgId, r.id, {
      machineId,
      kind: "breakdown",
      status: "fixed",
      reportedOn: "2026-11-02",
      description: "Clutch plate replaced",
      cost: "4500",
    });
    expect(fixed).toMatchObject({ status: "fixed", costPaise: 450000 });
    expect(fixed.fixedOn).not.toBeNull();
    expect((await getMachine(owner.client, orgId, machineId))?.status).toBe("active");
  });

  it("expenses are for finance roles only", async () => {
    const heads = await listExpenseCategories(owner.client, orgId);
    const labour = heads.find((h) => h.code === "labour")?.id ?? "";
    await createExpense(owner.client, orgId, {
      categoryId: labour,
      machineId,
      spentOn: "2026-11-02",
      amount: "5,000",
      paymentMode: "cash",
    });
    expect((await listExpenses(owner.client, orgId)).map((e) => e.amountPaise)).toEqual([500000]);
    expect(await listExpenses(op.client, orgId)).toEqual([]);
    expect(
      await code(
        createExpense(op.client, orgId, { categoryId: labour, spentOn: "2026-11-02", amount: "1" }),
      ),
    ).toBe("forbidden");
  });
});
