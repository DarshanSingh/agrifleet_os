import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useAppState } from "./app-state";
import { Outbox, type OutboxEntry, type OutboxKind, type OutboxValues } from "./outbox";
import { secureStorage } from "./secure-storage";
import { getSupabase } from "./supabase";

const boxes = new Map<string, Outbox>();
const outboxFor = (userId: string) => {
  let box = boxes.get(userId);
  if (!box) {
    box = new Outbox(secureStorage, userId);
    boxes.set(userId, box);
  }
  return box;
};

const RETRY_MS = 60_000;

/**
 * Offline entries for one business: list, add, remove, and sync now / when
 * the app comes to the foreground / every minute while this screen is open.
 */
export function useOutbox(orgId: string | undefined) {
  const { session } = useAppState();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const [entries, setEntries] = useState<readonly OutboxEntry[]>([]);
  const [syncing, setSyncing] = useState(false);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (!userId || !orgId) return;
    setEntries(await outboxFor(userId).list(orgId));
  }, [userId, orgId]);

  const syncNow = useCallback(async () => {
    if (!userId || !orgId || busy.current) return;
    busy.current = true;
    setSyncing(true);
    try {
      const r = await outboxFor(userId).sync(getSupabase());
      if (r.synced > 0) {
        await Promise.all(
          ["jobs", "fuel", "maintenance"].map((k) =>
            queryClient.invalidateQueries({ queryKey: [k, orgId] }),
          ),
        );
      }
    } finally {
      busy.current = false;
      setSyncing(false);
      await refresh();
    }
  }, [userId, orgId, queryClient, refresh]);

  const add = useCallback(
    async (values: OutboxValues, kind: OutboxKind = "job") => {
      if (!userId || !orgId) throw new Error("signed_out");
      await outboxFor(userId).add(orgId, values, kind);
      await refresh();
      void syncNow();
    },
    [userId, orgId, refresh, syncNow],
  );

  const remove = useCallback(
    async (id: string) => {
      if (!userId) return;
      await outboxFor(userId).remove(id);
      await refresh();
    },
    [userId, refresh],
  );

  useEffect(() => {
    // Deferred so the first render isn't interrupted by a state update.
    const first = setTimeout(() => void syncNow(), 0);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void syncNow();
    });
    const timer = setInterval(() => void syncNow(), RETRY_MS);
    return () => {
      clearTimeout(first);
      sub.remove();
      clearInterval(timer);
    };
  }, [syncNow]);

  return { entries, syncing, syncNow, add, remove };
}
