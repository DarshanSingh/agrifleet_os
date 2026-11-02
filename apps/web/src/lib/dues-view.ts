import "server-only";
import {
  listCustomers,
  listJobs,
  listReceivables,
  type AgriFleetClient,
  type Customer,
  type Job,
  type Receivable,
} from "@agrifleet/db";

export interface DueLine extends Receivable {
  readonly name: string;
  readonly village: string | null;
  readonly phone: string | null;
}

/** Receivables with names: customers, or the farmer typed on a job without one. */
export async function loadDues(supabase: AgriFleetClient, orgId: string): Promise<DueLine[]> {
  const [rows, customers] = await Promise.all([
    listReceivables(supabase, orgId),
    listCustomers(supabase, orgId, { includeInactive: true, limit: 5000 }),
  ]);
  const looseIds = rows.filter((r) => !r.customerId && r.jobId).map((r) => r.jobId as string);
  const jobs: readonly Job[] = looseIds.length
    ? await listJobs(supabase, orgId, { status: "done", limit: 5000 })
    : [];
  const byCustomer = new Map<string, Customer>(customers.map((c) => [c.id, c]));
  const byJob = new Map<string, Job>(jobs.map((j) => [j.id, j]));
  return rows.map((r) => {
    const c = r.customerId ? byCustomer.get(r.customerId) : undefined;
    const j = r.jobId ? byJob.get(r.jobId) : undefined;
    return {
      ...r,
      name: c?.name ?? j?.farmerName ?? "—",
      village: c?.village ?? j?.village ?? null,
      phone: c?.phone ?? j?.farmerPhone ?? null,
    };
  });
}
