import "server-only";
import {
  listCatalog,
  listExpenses,
  listFuel,
  listJobs,
  listMachines,
  listMaintenance,
  type AgriFleetClient,
} from "@agrifleet/db";
import type { Permission } from "@agrifleet/domain";

/** Everything a report needs for a date range, loading only what the viewer may see. */
export async function loadReportData(
  supabase: AgriFleetClient,
  orgId: string,
  range: { from?: string; to?: string },
  can: (p: Permission) => boolean,
) {
  const show = {
    money: can("reports:financial"),
    repairs: can("maintenance:view"),
    expenses: can("finance:view"),
    operators: can("reports:operations"),
  };
  const r = { ...range, limit: 5000 };
  const [machines, catalog, jobs, fuel, repairs, expenses] = await Promise.all([
    listMachines(supabase, orgId, { includeRetired: true }),
    listCatalog(supabase, orgId),
    listJobs(supabase, orgId, { ...r, status: "done" }),
    can("fuel:view") ? listFuel(supabase, orgId, r) : Promise.resolve([]),
    show.repairs ? listMaintenance(supabase, orgId, r) : Promise.resolve([]),
    show.expenses ? listExpenses(supabase, orgId, r) : Promise.resolve([]),
  ]);
  return { show, machines, catalog, jobs, fuel, repairs, expenses };
}
