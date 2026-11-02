import {
  createFuel,
  createJob,
  createMaintenance,
  DB_ERROR_MESSAGE_KEYS,
  DbError,
  type AgriFleetClient,
} from "@agrifleet/db";
import type { FuelFormValues, JobFormValues, MaintenanceFormValues } from "@agrifleet/validation";

/**
 * Offline entries ("outbox"): work done, diesel filled, breakdowns.
 *
 * An operator in a field with no signal can still log them. The entry is
 * kept on the phone (encrypted device storage) with a UUID made on the phone,
 * then sent when there's a connection. Sending the same entry twice is safe:
 * the database rejects a duplicate id and the create call returns the existing row.
 *
 * Entries are only removed after the server confirms them, or when the person
 * removes one themselves. A rejected entry (e.g. the machine was retired) stays
 * visible with the reason, so nothing disappears silently.
 */

export type OutboxKind = "job" | "fuel" | "breakdown";

type Offline<T> = T & { id: string; clientCreatedAt: string };
export type OutboxValues =
  Offline<JobFormValues> | Offline<FuelFormValues> | Offline<MaintenanceFormValues>;

export interface OutboxEntry {
  readonly id: string;
  readonly orgId: string;
  /** Missing on entries saved before diesel/breakdowns existed: those are jobs. */
  readonly kind?: OutboxKind;
  readonly values: OutboxValues;
  readonly state: "pending" | "failed";
  /** i18n key of the last rejection reason. */
  readonly error?: string;
  readonly attempts: number;
}

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Errors worth retrying later (no signal, expired session, server hiccup). */
const RETRYABLE = new Set<DbError["code"]>(["network", "session_expired", "unknown"]);

export const MAX_OUTBOX = 200;

const isEntry = (v: unknown): v is OutboxEntry => {
  if (typeof v !== "object" || v === null) return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e["id"] === "string" &&
    typeof e["orgId"] === "string" &&
    (e["state"] === "pending" || e["state"] === "failed") &&
    typeof e["values"] === "object" &&
    e["values"] !== null
  );
};

export class Outbox {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: KeyValueStore,
    /** One outbox per signed-in user, so a shared phone never mixes entries. */
    private readonly userId: string,
  ) {}

  private get key() {
    return `af_outbox_${this.userId}`;
  }

  /** Serialise read-modify-write so concurrent calls can't lose entries. */
  private locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async read(): Promise<OutboxEntry[]> {
    const raw = await this.store.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
    } catch {
      return [];
    }
  }

  private async write(entries: readonly OutboxEntry[]): Promise<void> {
    if (entries.length === 0) await this.store.removeItem(this.key);
    else await this.store.setItem(this.key, JSON.stringify(entries));
  }

  list(orgId?: string): Promise<readonly OutboxEntry[]> {
    return this.locked(async () => {
      const all = await this.read();
      return orgId ? all.filter((e) => e.orgId === orgId) : all;
    });
  }

  add(orgId: string, values: OutboxValues, kind: OutboxKind = "job"): Promise<OutboxEntry> {
    return this.locked(async () => {
      const all = await this.read();
      if (all.length >= MAX_OUTBOX) throw new Error("outbox_full");
      const entry: OutboxEntry = {
        id: values.id,
        orgId,
        kind,
        values,
        state: "pending",
        attempts: 0,
      };
      await this.write([...all.filter((e) => e.id !== entry.id), entry]);
      return entry;
    });
  }

  remove(id: string): Promise<void> {
    return this.locked(async () => this.write((await this.read()).filter((e) => e.id !== id)));
  }

  /**
   * Send every pending entry. Returns how many were saved and how many are
   * still waiting. Failed entries are not retried automatically.
   */
  sync(client: AgriFleetClient): Promise<{ synced: number; waiting: number; failed: number }> {
    return this.locked(async () => {
      const all = await this.read();
      const keep: OutboxEntry[] = [];
      let synced = 0;
      let offline = false;
      for (const e of all) {
        if (e.state !== "pending" || offline) {
          keep.push(e);
          continue;
        }
        try {
          await send(client, e);
          synced += 1;
        } catch (err) {
          const code = err instanceof DbError ? err.code : "network";
          if (RETRYABLE.has(code)) {
            keep.push({ ...e, attempts: e.attempts + 1 });
            // No point hammering the network for the rest of the queue.
            if (code === "network") offline = true;
          } else {
            const fieldKey = err instanceof DbError ? Object.values(err.fieldErrors)[0] : undefined;
            keep.push({
              ...e,
              state: "failed",
              attempts: e.attempts + 1,
              error: fieldKey ?? DB_ERROR_MESSAGE_KEYS[code],
            });
          }
        }
      }
      await this.write(keep);
      return {
        synced,
        waiting: keep.filter((e) => e.state === "pending").length,
        failed: keep.filter((e) => e.state === "failed").length,
      };
    });
  }
}

function send(client: AgriFleetClient, e: OutboxEntry): Promise<unknown> {
  switch (e.kind ?? "job") {
    case "fuel":
      return createFuel(client, e.orgId, e.values as FuelFormValues);
    case "breakdown":
      return createMaintenance(client, e.orgId, e.values as MaintenanceFormValues);
    default:
      return createJob(client, e.orgId, e.values as JobFormValues);
  }
}
