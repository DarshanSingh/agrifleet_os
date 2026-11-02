import { listCatalog, listMachines, type Catalog, type Machine } from "@agrifleet/db";
import { useQuery } from "@tanstack/react-query";
import { useAppState } from "./app-state";
import { secureStorage } from "./secure-storage";
import { getSupabase } from "./supabase";

export interface Fleet {
  machines: readonly Machine[];
  catalog: Catalog;
  /** True when this came from the phone because the server couldn't be reached. */
  fromCache: boolean;
}

/**
 * Machines + units, saved on the phone after every successful load so the
 * "log work" form still works with no signal.
 */
export function useFleet(orgId: string | undefined) {
  const { session } = useAppState();
  const key = `af_fleet_${session?.user.id ?? "anon"}_${orgId ?? ""}`;
  return useQuery({
    queryKey: ["fleet", orgId],
    enabled: Boolean(orgId && session),
    staleTime: 60_000,
    queryFn: async (): Promise<Fleet> => {
      const id = orgId ?? "";
      try {
        const [machines, catalog] = await Promise.all([
          listMachines(getSupabase(), id),
          listCatalog(getSupabase(), id),
        ]);
        void secureStorage
          .setItem(key, JSON.stringify({ machines, catalog }))
          .catch(() => undefined);
        return { machines, catalog, fromCache: false };
      } catch (e) {
        const raw = await secureStorage.getItem(key).catch(() => null);
        if (!raw) throw e;
        const saved = JSON.parse(raw) as { machines: Machine[]; catalog: Catalog };
        return { ...saved, fromCache: true };
      }
    },
  });
}
