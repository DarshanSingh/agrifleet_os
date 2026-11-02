import "server-only";
import {
  listExpenses,
  listFuel,
  listJobs,
  listMaintenance,
  type AgriFleetClient,
} from "@agrifleet/db";
import { costSummary, type Permission } from "@agrifleet/domain";

/**
 * Work done and costs for a date range (optionally one machine), loading only
 * what the viewer may see. RLS would hide the rest anyway; skipping the
 * queries keeps totals honest about what's included.
 */
export async function loadCostSummary(
  supabase: AgriFleetClient,
  orgId: string,
  range: { from?: string; to?: string; machineId?: string },
  can: (p: Permission) => boolean,
) {
  const show = {
    work: can("jobs:manage") || can("finance:view"),
    diesel: can("jobs:manage") || can("finance:view"),
    repairs: can("maintenance:view"),
    expenses: can("finance:view"),
  };
  const r = { ...range, limit: 5000 };
  const [jobs, fuel, repairs, expenses] = await Promise.all([
    show.work ? listJobs(supabase, orgId, { ...r, status: "done" }) : Promise.resolve([]),
    show.diesel ? listFuel(supabase, orgId, r) : Promise.resolve([]),
    show.repairs ? listMaintenance(supabase, orgId, r) : Promise.resolve([]),
    show.expenses ? listExpenses(supabase, orgId, r) : Promise.resolve([]),
  ]);
  return {
    show,
    summary: costSummary({
      work: jobs.map((j) => j.amountPaise ?? 0),
      diesel: fuel.map((f) => f.amountPaise),
      repairs: repairs.map((m) => m.costPaise),
      expenses: expenses.map((e) => e.amountPaise),
    }),
    litres: fuel.reduce((a, f) => a + f.litres, 0),
    any: show.work || show.diesel || show.repairs || show.expenses,
  };
}
