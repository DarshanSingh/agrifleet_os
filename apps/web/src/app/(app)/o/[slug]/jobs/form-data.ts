import "server-only";
import {
  listCatalog,
  listCustomers,
  listMachines,
  listMembers,
  type AgriFleetClient,
} from "@agrifleet/db";
import type { Translate } from "@agrifleet/i18n";
import type { MachineOption } from "@/components/jobs/job-form";
import { selectableItems, unitLabel } from "@/lib/machines-view";

/** Options for the job form. Customers and operators only for managers. */
export async function jobFormData(
  supabase: AgriFleetClient,
  orgId: string,
  isManager: boolean,
  t: Translate,
  current?: { machineId?: string; unitId?: string; customerId?: string | null },
) {
  const [machines, catalog, customers, members] = await Promise.all([
    listMachines(supabase, orgId, { includeRetired: true }),
    listCatalog(supabase, orgId),
    isManager ? listCustomers(supabase, orgId, { limit: 1000 }) : Promise.resolve([]),
    isManager ? listMembers(supabase, orgId) : Promise.resolve([]),
  ]);
  const machineOptions: MachineOption[] = machines
    .filter((m) => m.status !== "retired" || m.id === current?.machineId)
    .map((m) => ({
      id: m.id,
      name: m.name,
      defaultUnitId: m.defaultUnitId,
      defaultRatePaise: m.defaultRatePaise,
    }));
  return {
    machines: machineOptions,
    units: selectableItems(catalog.units, current?.unitId, (u) => unitLabel(u, t)),
    customers: customers
      .filter((c) => c.active || c.id === current?.customerId)
      .map((c) => ({ value: c.id, label: c.village ? `${c.name} (${c.village})` : c.name })),
    operators: members
      .filter((m) => m.status === "active")
      .map((m) => ({ value: m.userId, label: m.fullName })),
  };
}
