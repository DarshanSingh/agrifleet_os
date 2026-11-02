/** Payments and dues through the real API. LOCAL stack only. */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createAgriFleetClient,
  createCustomer,
  createJob,
  createMachine,
  createOrganization,
  createPayment,
  DbError,
  listCatalog,
  listReceivables,
  parsePublicSupabaseEnv,
  voidPayment,
} from "../src";

const env = parsePublicSupabaseEnv(
  { url: process.env["SUPABASE_URL"], publishableKey: process.env["SUPABASE_PUBLISHABLE_KEY"] },
  "integration test (set by scripts/db/test-integration.sh)",
);
const RUN = randomUUID().slice(0, 8);

describe("payments and dues (integration)", () => {
  it("dues = done work − payments, per customer and per loose job", async () => {
    const client = createAgriFleetClient(env, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await client.auth.signUp({
      email: `pay-${RUN}@example.com`,
      password: `Agri${RUN}9fleet`,
      options: { data: { full_name: "Pay owner" } },
    });
    if (error) throw new Error(`sign-up failed: ${error.code ?? "unknown"}`);
    const orgId = (
      await createOrganization(client, {
        name: `Pay ${RUN}`,
        slug: `pay-${RUN}`,
        stateCode: "HR",
        defaultLocale: "en",
      })
    ).id;
    const catalog = await listCatalog(client, orgId);
    const machineId = (
      await createMachine(client, orgId, {
        name: "Baler 1",
        categoryId: catalog.categories.find((c) => c.code === "baler")?.id ?? "",
        defaultUnitId: catalog.units.find((u) => u.code === "acre")?.id ?? "",
        defaultRate: "1200",
      })
    ).id;
    const ramesh = await createCustomer(client, orgId, { name: "Ramesh" });
    await createJob(client, orgId, {
      customerId: ramesh.id,
      machineId,
      quantity: "2.5",
      status: "done",
      workDate: "2026-11-02",
    });
    const loose = await createJob(client, orgId, {
      farmerName: "Balwan",
      machineId,
      quantity: "1",
      status: "done",
      workDate: "2026-11-02",
    });

    const p = await createPayment(client, orgId, {
      customerId: ramesh.id,
      receivedOn: "2026-11-02",
      amount: "1000",
      mode: "upi",
    });
    await createPayment(client, orgId, {
      jobId: loose.id,
      receivedOn: "2026-11-02",
      amount: "200",
    });

    let dues = await listReceivables(client, orgId);
    expect(dues.find((d) => d.customerId === ramesh.id)).toMatchObject({
      billedPaise: 300000,
      paidPaise: 100000,
      balancePaise: 200000,
    });
    expect(dues.find((d) => d.jobId === loose.id)).toMatchObject({
      customerId: null,
      billedPaise: 120000,
      balancePaise: 100000,
    });

    await voidPayment(client, orgId, p.id);
    dues = await listReceivables(client, orgId);
    expect(dues.find((d) => d.customerId === ramesh.id)?.balancePaise).toBe(300000);

    const err = await createPayment(client, orgId, { receivedOn: "2026-11-02", amount: "1" }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(DbError);
    expect((err as DbError).fieldErrors["customerId"]).toBe("validation.payment.customer.required");
  });
});
