/**
 * Customers and jobs through the real API, including an operator who joins by
 * invite link and logs work with a phone-made id (offline sync).
 * LOCAL stack only (see onboarding.int.test.ts).
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  acceptInvitation,
  createAgriFleetClient,
  createCustomer,
  createInvitation,
  createJob,
  createMachine,
  createOrganization,
  DbError,
  getJob,
  listCatalog,
  listCustomers,
  listJobs,
  parsePublicSupabaseEnv,
  progressJob,
  setJobStatus,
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
    email: `jobs-${RUN}-${label}@example.com`,
    password: `Agri${RUN}9fleet`,
    options: { data: { full_name: `Jobs ${label}` } },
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

describe("customers and jobs (integration)", () => {
  let owner: Awaited<ReturnType<typeof user>>;
  let op: Awaited<ReturnType<typeof user>>;
  let orgId = "";
  let machineId = "";
  let acreId = "";

  beforeAll(async () => {
    owner = await user("owner");
    op = await user("op");
    const org = await createOrganization(owner.client, {
      name: `Jobs ${RUN}`,
      slug: `jobs-${RUN}`,
      stateCode: "HR",
      defaultLocale: "hi",
    });
    orgId = org.id;
    const catalog = await listCatalog(owner.client, orgId);
    const bale = catalog.units.find((u) => u.code === "bale")?.id ?? "";
    acreId = catalog.units.find((u) => u.code === "acre")?.id ?? "";
    const baler = catalog.categories.find((c) => c.code === "baler")?.id ?? "";
    machineId = (
      await createMachine(owner.client, orgId, {
        name: "Baler 1",
        categoryId: baler,
        defaultUnitId: bale,
        defaultRate: "45",
      })
    ).id;
    const invite = await createInvitation(owner.client, orgId, { role: "operator" });
    await acceptInvitation(op.client, invite.token);
  });

  it("owner books a job for a customer; amount comes from the database", async () => {
    const c = await createCustomer(owner.client, orgId, {
      name: "Ramesh Kumar",
      phone: "98123 45678",
      village: "Sathan",
    });
    expect(c.phone).toBe("+919812345678");
    expect(
      await code(createCustomer(owner.client, orgId, { name: "Other", phone: "+91 98123 45678" })),
    ).toBe("duplicate");
    expect(
      (await listCustomers(owner.client, orgId, { search: "ram" })).map((x) => x.name),
    ).toEqual(["Ramesh Kumar"]);
    expect((await listCustomers(owner.client, orgId, { search: "45678" })).length).toBe(1);

    const job = await createJob(owner.client, orgId, {
      customerId: c.id,
      machineId,
      operatorId: op.id,
      unitId: acreId,
      rate: "1200",
      workDate: "2026-11-02",
    });
    expect(job).toMatchObject({
      farmerName: "Ramesh Kumar",
      village: "Sathan",
      status: "booked",
      ratePaise: 120000,
    });

    const done = await progressJob(op.client, orgId, job.id, { status: "done", quantity: "2.5" });
    expect(done).toMatchObject({ status: "done", quantity: 2.5, amountPaise: 300000 });
    expect(done.completedAt).not.toBeNull();
    expect(
      await code(progressJob(op.client, orgId, job.id, { status: "done", quantity: "9" })),
    ).toBe("forbidden");

    // Owner can reopen and cancel.
    expect((await setJobStatus(owner.client, orgId, job.id, "cancelled")).status).toBe("cancelled");
  });

  it("operator logs offline work exactly once, at the machine's rate", async () => {
    const id = randomUUID();
    const values = {
      id,
      clientCreatedAt: new Date(Date.now() - 3_600_000).toISOString(),
      farmerName: "Balwan",
      machineId,
      operatorId: op.id,
      quantity: "120",
      baleCount: "120",
      status: "done" as const,
      workDate: "2026-11-02",
    };
    const first = await createJob(op.client, orgId, values);
    const again = await createJob(op.client, orgId, values); // retry after a lost response
    expect(again.id).toBe(first.id);
    expect(first).toMatchObject({ ratePaise: 4500, amountPaise: 540000 });
    expect((await listJobs(owner.client, orgId)).filter((j) => j.id === id)).toHaveLength(1);

    expect(
      await code(createJob(op.client, orgId, { ...values, id: randomUUID(), rate: "1" })),
    ).toBe("forbidden");
    expect(await listCustomers(op.client, orgId)).toEqual([]);
    // Operator sees only their jobs; both here are theirs.
    expect((await listJobs(op.client, orgId)).every((j) => j.operatorId === op.id)).toBe(true);
    expect(await getJob(op.client, orgId, id)).not.toBeNull();
  });
});
