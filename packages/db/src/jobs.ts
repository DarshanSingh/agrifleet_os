import { isJobStatus, type JobStatus } from "@agrifleet/domain";
import {
  jobProgressSchema,
  jobSchema,
  type JobFormValues,
  type JobInput,
  type JobProgressValues,
} from "@agrifleet/validation";
import type { AgriFleetClient } from "./client";
import type { Database } from "./database.types";

type JobInsert = Database["public"]["Tables"]["jobs"]["Insert"];
import { DbError } from "./errors";
import { failWrite, parseOrThrow } from "./shared";

export interface Job {
  readonly id: string;
  readonly customerId: string | null;
  readonly farmerName: string | null;
  readonly farmerPhone: string | null;
  readonly village: string | null;
  readonly machineId: string;
  readonly operatorId: string | null;
  readonly unitId: string;
  readonly quantity: number | null;
  readonly ratePaise: number | null;
  /** Computed by the database. */
  readonly amountPaise: number | null;
  readonly baleCount: number | null;
  readonly status: JobStatus;
  readonly workDate: string;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly notes: string | null;
  readonly clientCreatedAt: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string;
}

const COLUMNS =
  "id, customer_id, farmer_name, farmer_phone, village, machine_id, operator_id, unit_id, quantity, rate_paise, amount_paise, bale_count, status, work_date, started_at, completed_at, notes, client_created_at, created_by, created_at";

interface Row {
  id: string;
  customer_id: string | null;
  farmer_name: string | null;
  farmer_phone: string | null;
  village: string | null;
  machine_id: string;
  operator_id: string | null;
  unit_id: string;
  quantity: number | null;
  rate_paise: number | null;
  amount_paise: number | null;
  bale_count: number | null;
  status: string;
  work_date: string;
  started_at: string | null;
  completed_at: string | null;
  notes: string | null;
  client_created_at: string | null;
  created_by: string | null;
  created_at: string;
}

const num = (v: number | string | null) => (v === null ? null : Number(v));

export const toJob = (r: Row): Job => ({
  id: r.id,
  customerId: r.customer_id,
  farmerName: r.farmer_name,
  farmerPhone: r.farmer_phone,
  village: r.village,
  machineId: r.machine_id,
  operatorId: r.operator_id,
  unitId: r.unit_id,
  quantity: num(r.quantity),
  ratePaise: num(r.rate_paise),
  amountPaise: num(r.amount_paise),
  baleCount: r.bale_count,
  status: isJobStatus(r.status) ? r.status : "booked",
  workDate: r.work_date,
  startedAt: r.started_at,
  completedAt: r.completed_at,
  notes: r.notes,
  clientCreatedAt: r.client_created_at,
  createdBy: r.created_by,
  createdAt: r.created_at,
});

export interface JobFilter {
  status?: JobStatus | "open";
  from?: string;
  to?: string;
  machineId?: string;
  customerId?: string;
  operatorId?: string;
  /** Only jobs with no operator assigned. */
  unassigned?: boolean;
  limit?: number;
}

/** RLS decides the rows: operators only get their own jobs. */
export async function listJobs(
  client: AgriFleetClient,
  organizationId: string,
  f: JobFilter = {},
): Promise<readonly Job[]> {
  let q = client.from("jobs").select(COLUMNS).eq("organization_id", organizationId);
  if (f.status === "open") q = q.in("status", ["booked", "in_progress"]);
  else if (f.status) q = q.eq("status", f.status);
  if (f.from) q = q.gte("work_date", f.from);
  if (f.to) q = q.lte("work_date", f.to);
  if (f.machineId) q = q.eq("machine_id", f.machineId);
  if (f.customerId) q = q.eq("customer_id", f.customerId);
  if (f.operatorId) q = q.eq("operator_id", f.operatorId);
  if (f.unassigned) q = q.is("operator_id", null);
  const { data, error } = await q
    .order("work_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(f.limit ?? 200);
  if (error) failWrite(error);
  return (data ?? []).map(toJob);
}

export async function getJob(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
): Promise<Job | null> {
  const { data, error } = await client
    .from("jobs")
    .select(COLUMNS)
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (error) failWrite(error);
  return data ? toJob(data) : null;
}

const columns = (j: JobInput) => ({
  customer_id: j.customerId ?? null,
  // A linked customer's details are copied by the database; typed ones are kept otherwise.
  farmer_name: j.customerId ? null : (j.farmerName ?? null),
  farmer_phone: j.customerId ? null : (j.farmerPhone ?? null),
  village: j.customerId ? null : (j.village ?? null),
  machine_id: j.machineId,
  operator_id: j.operatorId ?? null,
  ...(j.unitId ? { unit_id: j.unitId } : {}),
  quantity: j.quantity ?? null,
  rate_paise: j.ratePaise ?? null,
  bale_count: j.baleCount ?? null,
  status: j.status,
  work_date: j.workDate,
  notes: j.notes ?? null,
});

/**
 * Create a job. With a client id (offline entry) the call is idempotent:
 * if that id already exists and is visible, the existing job is returned.
 */
export async function createJob(
  client: AgriFleetClient,
  organizationId: string,
  values: JobFormValues,
): Promise<Job> {
  const j = parseOrThrow(jobSchema, values);
  const { data, error } = await client
    .from("jobs")
    // unit_id may be omitted: the database fills in the machine's default unit
    // (and rejects the row if the machine has none), so the cast is safe.
    .insert({
      organization_id: organizationId,
      ...(j.id ? { id: j.id } : {}),
      ...(j.clientCreatedAt ? { client_created_at: j.clientCreatedAt } : {}),
      ...columns(j),
    } as JobInsert)
    .select(COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505" && j.id) {
      const existing = await getJob(client, organizationId, j.id);
      if (existing) return existing;
    }
    // The only NOT NULL the form can leave empty is the unit (machine has no default).
    if (error.code === "23502") {
      throw new DbError("invalid_input", {
        sourceCode: "23502",
        fieldErrors: { unitId: "validation.job.unit.required" },
      });
    }
    failWrite(error);
  }
  if (!data) throw new DbError("unknown");
  return toJob(data);
}

/** Full edit by a manager. */
export async function updateJob(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
  values: JobFormValues,
): Promise<Job> {
  const j = parseOrThrow(jobSchema, values);
  const { data, error } = await client
    .from("jobs")
    .update(columns(j))
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
  return toJob(data);
}

/** Start or finish a job (operators on their own jobs, managers on any). */
export async function progressJob(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
  values: JobProgressValues,
): Promise<Job> {
  const p = parseOrThrow(jobProgressSchema, values);
  const { data, error } = await client
    .from("jobs")
    .update({
      status: p.status,
      ...(p.quantity !== undefined ? { quantity: p.quantity } : {}),
      ...(p.baleCount !== undefined ? { bale_count: p.baleCount } : {}),
      ...(p.notes !== undefined ? { notes: p.notes } : {}),
    })
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
  return toJob(data);
}

/** Manager-only status change (cancel, reopen). RLS/trigger refuse anyone else. */
export async function setJobStatus(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
  status: JobStatus,
): Promise<Job> {
  const { data, error } = await client
    .from("jobs")
    .update({ status })
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
  return toJob(data);
}

export interface JobTotals {
  readonly count: number;
  readonly doneCount: number;
  readonly openCount: number;
  /** Sum of done jobs' amounts, paise. */
  readonly doneAmountPaise: number;
}

export function totalsOf(jobs: readonly Job[]): JobTotals {
  let doneCount = 0;
  let openCount = 0;
  let doneAmountPaise = 0;
  for (const j of jobs) {
    if (j.status === "done") {
      doneCount += 1;
      doneAmountPaise += j.amountPaise ?? 0;
    } else if (j.status === "booked" || j.status === "in_progress") openCount += 1;
  }
  return { count: jobs.length, doneCount, openCount, doneAmountPaise };
}
