"use server";

import { createJob, listMyMemberships, progressJob, setJobStatus, updateJob } from "@agrifleet/db";
import { hasPermission, isJobStatus } from "@agrifleet/domain";
import type { JobFormValues } from "@agrifleet/validation";
import { revalidatePath } from "next/cache";
import { actionClient, actionFailure, pickStrings, type ActionFailure } from "@/lib/action-helpers";
import { isUuid } from "@/lib/machines-view";
import { orgPath } from "@/lib/routes";

/**
 * Job actions. The database decides (RLS + guard trigger in migration 0007);
 * here an operator's request is also narrowed to what they may send, so they
 * get a clear form error instead of a permission failure.
 * Nothing here logs farmer names, phones or villages.
 */

export type JobResult = { ok: true; id: string } | ActionFailure;

const FIELDS = [
  "customerId",
  "farmerName",
  "farmerPhone",
  "village",
  "machineId",
  "operatorId",
  "unitId",
  "quantity",
  "rate",
  "baleCount",
  "status",
  "workDate",
  "notes",
] as const;

const refresh = (slug: string) => {
  revalidatePath(orgPath(slug, "jobs"), "layout");
  revalidatePath(orgPath(slug, "customers"), "layout");
  revalidatePath(orgPath(slug, "dashboard"));
};

async function context(orgId: string) {
  const { supabase, userId } = await actionClient();
  const membership = (await listMyMemberships(supabase)).find((m) => m.organizationId === orgId);
  return {
    supabase,
    userId,
    isManager: membership ? hasPermission(membership.role, "jobs:manage") : false,
  };
}

function valuesFor(raw: unknown, isManager: boolean, userId: string): JobFormValues {
  const v = pickStrings(raw, FIELDS);
  if (isManager) return v as JobFormValues;
  // Operators log their own work, by farmer name, at the machine's rate.
  const { customerId: _c, rate: _r, operatorId: _o, ...rest } = v;
  return { ...rest, operatorId: userId } as JobFormValues;
}

export async function createJobAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<JobResult> {
  if (!isUuid(orgId) || typeof slug !== "string")
    return { ok: false, formError: "errors.invalidInput" };
  try {
    const { supabase, userId, isManager } = await context(orgId);
    const job = await createJob(supabase, orgId, valuesFor(values, isManager, userId));
    refresh(slug);
    return { ok: true, id: job.id };
  } catch (e) {
    return actionFailure(e, "createJob");
  }
}

export async function updateJobAction(
  orgId: unknown,
  slug: unknown,
  id: unknown,
  values: unknown,
): Promise<JobResult> {
  if (!isUuid(orgId) || !isUuid(id) || typeof slug !== "string")
    return { ok: false, formError: "errors.invalidInput" };
  try {
    const { supabase } = await context(orgId);
    const job = await updateJob(supabase, orgId, id, pickStrings(values, FIELDS) as JobFormValues);
    refresh(slug);
    return { ok: true, id: job.id };
  } catch (e) {
    return actionFailure(e, "updateJob");
  }
}

export async function progressJobAction(
  orgId: unknown,
  slug: unknown,
  id: unknown,
  values: unknown,
): Promise<JobResult> {
  if (!isUuid(orgId) || !isUuid(id) || typeof slug !== "string")
    return { ok: false, formError: "errors.invalidInput" };
  try {
    const { supabase } = await context(orgId);
    const v = pickStrings(values, ["status", "quantity", "baleCount", "notes"] as const);
    const job = await progressJob(supabase, orgId, id, v as { status: "in_progress" | "done" });
    refresh(slug);
    return { ok: true, id: job.id };
  } catch (e) {
    return actionFailure(e, "progressJob");
  }
}

export async function setJobStatusAction(
  orgId: unknown,
  slug: unknown,
  id: unknown,
  status: unknown,
): Promise<JobResult> {
  if (
    !isUuid(orgId) ||
    !isUuid(id) ||
    typeof slug !== "string" ||
    !isJobStatus(status) ||
    status === "done"
  ) {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    const { supabase } = await context(orgId);
    const job = await setJobStatus(supabase, orgId, id, status);
    refresh(slug);
    return { ok: true, id: job.id };
  } catch (e) {
    return actionFailure(e, "setJobStatus");
  }
}
