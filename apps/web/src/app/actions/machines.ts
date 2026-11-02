"use server";

import {
  addCatalogItem,
  createMachine,
  DB_ERROR_MESSAGE_KEYS,
  DbError,
  setCatalogItemActive,
  updateMachine,
} from "@agrifleet/db";
import type { MachineFormValues } from "@agrifleet/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/machines-view";
import { LOGIN_PATH, orgPath } from "@/lib/routes";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

/**
 * Machine actions. Validation runs again in packages/db; RLS decides who may
 * write (owner/admin/fleet manager). Nothing here logs machine names or numbers.
 */

export type MachineResult =
  { ok: true; id: string } | { ok: false; formError: string; fieldErrors?: Record<string, string> };

export type CatalogResult = { ok: true } | { ok: false; formError: string };

async function client() {
  const supabase = await createSupabaseServerClient();
  if (!(await getCurrentUser(supabase))) redirect(LOGIN_PATH);
  return supabase;
}

function failure(
  error: unknown,
  where: string,
): { ok: false; formError: string; fieldErrors?: Record<string, string> } {
  if (error instanceof DbError) {
    if (error.code === "unknown" || error.code === "network") {
      console.error(JSON.stringify({ level: "error", where, code: error.sourceCode ?? null }));
    }
    const formError = DB_ERROR_MESSAGE_KEYS[error.code];
    return Object.keys(error.fieldErrors).length > 0
      ? { ok: false, formError, fieldErrors: { ...error.fieldErrors } }
      : { ok: false, formError };
  }
  console.error(JSON.stringify({ level: "error", where, code: "thrown" }));
  return { ok: false, formError: "errors.unknown" };
}

/** Only plain string fields are passed on; anything else is dropped. */
function formValues(raw: unknown): MachineFormValues {
  const src = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<string, string> = {};
  for (const k of [
    "name",
    "categoryId",
    "registrationNo",
    "makeModel",
    "yearOfPurchase",
    "status",
    "defaultUnitId",
    "defaultRate",
    "notes",
  ]) {
    const v = src[k];
    if (typeof v === "string") out[k] = v;
  }
  return out as MachineFormValues;
}

const refresh = (slug: string) => {
  revalidatePath(orgPath(slug, "machines"), "layout");
  revalidatePath(orgPath(slug, "dashboard"));
};

export async function createMachineAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<MachineResult> {
  if (!isUuid(orgId) || typeof slug !== "string")
    return { ok: false, formError: "errors.invalidInput" };
  try {
    const m = await createMachine(await client(), orgId, formValues(values));
    refresh(slug);
    return { ok: true, id: m.id };
  } catch (e) {
    return failure(e, "createMachine");
  }
}

export async function updateMachineAction(
  orgId: unknown,
  slug: unknown,
  machineId: unknown,
  values: unknown,
): Promise<MachineResult> {
  if (!isUuid(orgId) || !isUuid(machineId) || typeof slug !== "string") {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    const m = await updateMachine(await client(), orgId, machineId, formValues(values));
    refresh(slug);
    return { ok: true, id: m.id };
  } catch (e) {
    return failure(e, "updateMachine");
  }
}

const isKind = (k: unknown): k is "category" | "unit" => k === "category" || k === "unit";

export async function addCatalogItemAction(
  orgId: unknown,
  slug: unknown,
  kind: unknown,
  name: unknown,
): Promise<CatalogResult> {
  if (!isUuid(orgId) || typeof slug !== "string" || !isKind(kind) || typeof name !== "string") {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    await addCatalogItem(await client(), orgId, kind, name);
    refresh(slug);
    return { ok: true };
  } catch (e) {
    const f = failure(e, "addCatalogItem");
    return { ok: false, formError: f.fieldErrors?.["name"] ?? f.formError };
  }
}

export async function setCatalogItemActiveAction(
  orgId: unknown,
  slug: unknown,
  kind: unknown,
  id: unknown,
  active: unknown,
): Promise<CatalogResult> {
  if (
    !isUuid(orgId) ||
    typeof slug !== "string" ||
    !isKind(kind) ||
    !isUuid(id) ||
    typeof active !== "boolean"
  ) {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    await setCatalogItemActive(await client(), orgId, kind, id, active);
    refresh(slug);
    return { ok: true };
  } catch (e) {
    return { ok: false, formError: failure(e, "setCatalogItemActive").formError };
  }
}
