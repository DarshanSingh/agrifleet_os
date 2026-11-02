import "server-only";
import { listCatalog, listMachines, type Catalog, type Machine } from "@agrifleet/db";
import { hasPermission } from "@agrifleet/domain";
import { notFound } from "next/navigation";
import { getOrgContext } from "@/lib/org-context";
import { getSessionContext } from "@/lib/session";

/** Membership + permission checks shared by every machines page. */
export async function machinesContext(slug: string, need: "view" | "manage" = "view") {
  const { membership } = await getOrgContext(slug);
  if (!hasPermission(membership.role, need === "view" ? "machines:view" : "machines:manage"))
    notFound();
  const { supabase } = await getSessionContext();
  return {
    membership,
    supabase,
    canManage: hasPermission(membership.role, "machines:manage"),
  };
}

/** null on failure, so pages render an error state instead of crashing. */
export const safe = <T>(p: Promise<T>): Promise<T | null> =>
  p.then(
    (d) => d,
    () => null,
  );

export type { Catalog, Machine };
export { listCatalog, listMachines };
