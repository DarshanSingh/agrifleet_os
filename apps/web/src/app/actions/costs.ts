"use server";

import {
  addExpenseCategory,
  createExpense,
  createFuel,
  createMaintenance,
  createPayment,
  listMyMemberships,
  setExpenseCategoryActive,
  updateMaintenance,
  voidExpense,
  voidFuel,
  voidMaintenance,
  voidPayment,
} from "@agrifleet/db";
import { hasPermission, type Permission } from "@agrifleet/domain";
import type {
  ExpenseFormValues,
  FuelFormValues,
  MaintenanceFormValues,
  PaymentFormValues,
} from "@agrifleet/validation";
import { revalidatePath } from "next/cache";
import { actionClient, actionFailure, pickStrings, type ActionFailure } from "@/lib/action-helpers";
import { isUuid } from "@/lib/machines-view";
import { orgPath } from "@/lib/routes";

/**
 * Diesel, maintenance and expense actions. RLS and the guard triggers in
 * migration 0008 are the real rules; an operator's request is narrowed here to
 * what they may send so they get a clear answer. No free text is logged.
 */

export type CostResult = { ok: true; id: string } | ActionFailure;
export type SimpleResult = { ok: true } | ActionFailure;

const bad = (): ActionFailure => ({ ok: false, formError: "errors.invalidInput" });

const refresh = (slug: string, section: "fuel" | "maintenance" | "finance") => {
  revalidatePath(orgPath(slug, section), "layout");
  revalidatePath(orgPath(slug, "machines"), "layout");
  revalidatePath(orgPath(slug, "dashboard"));
};

async function context(orgId: string) {
  const { supabase, userId } = await actionClient();
  const m = (await listMyMemberships(supabase)).find((x) => x.organizationId === orgId);
  return { supabase, userId, can: (p: Permission) => (m ? hasPermission(m.role, p) : false) };
}

// Diesel -----------------------------------------------------------------------
const FUEL_FIELDS = [
  "machineId",
  "operatorId",
  "filledOn",
  "litres",
  "amount",
  "meterReading",
  "station",
  "notes",
] as const;

export async function createFuelAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<CostResult> {
  if (!isUuid(orgId) || typeof slug !== "string") return bad();
  try {
    const { supabase, userId, can } = await context(orgId);
    const v = pickStrings(values, FUEL_FIELDS) as FuelFormValues;
    // Operators always log their own fill-ups.
    const input = can("jobs:manage") ? v : { ...v, operatorId: userId };
    const row = await createFuel(supabase, orgId, input);
    refresh(slug, "fuel");
    return { ok: true, id: row.id };
  } catch (e) {
    return actionFailure(e, "createFuel");
  }
}

// Maintenance --------------------------------------------------------------------
const MAINT_FIELDS = [
  "machineId",
  "kind",
  "status",
  "reportedOn",
  "fixedOn",
  "description",
  "cost",
  "vendor",
] as const;

export async function createMaintenanceAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<CostResult> {
  if (!isUuid(orgId) || typeof slug !== "string") return bad();
  try {
    const { supabase, can } = await context(orgId);
    const v = pickStrings(values, MAINT_FIELDS) as MaintenanceFormValues;
    const input: MaintenanceFormValues = can("jobs:manage")
      ? v
      : {
          machineId: v.machineId,
          reportedOn: v.reportedOn,
          description: v.description,
          kind: "breakdown",
          status: "open",
        };
    const row = await createMaintenance(supabase, orgId, input);
    refresh(slug, "maintenance");
    return { ok: true, id: row.id };
  } catch (e) {
    return actionFailure(e, "createMaintenance");
  }
}

export async function updateMaintenanceAction(
  orgId: unknown,
  slug: unknown,
  id: unknown,
  values: unknown,
): Promise<CostResult> {
  if (!isUuid(orgId) || !isUuid(id) || typeof slug !== "string") return bad();
  try {
    const { supabase } = await context(orgId);
    const row = await updateMaintenance(
      supabase,
      orgId,
      id,
      pickStrings(values, MAINT_FIELDS) as MaintenanceFormValues,
    );
    refresh(slug, "maintenance");
    return { ok: true, id: row.id };
  } catch (e) {
    return actionFailure(e, "updateMaintenance");
  }
}

// Expenses ---------------------------------------------------------------------
const EXP_FIELDS = [
  "categoryId",
  "machineId",
  "spentOn",
  "amount",
  "paidTo",
  "paymentMode",
  "notes",
] as const;

export async function createExpenseAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<CostResult> {
  if (!isUuid(orgId) || typeof slug !== "string") return bad();
  try {
    const { supabase } = await context(orgId);
    const row = await createExpense(
      supabase,
      orgId,
      pickStrings(values, EXP_FIELDS) as ExpenseFormValues,
    );
    refresh(slug, "finance");
    return { ok: true, id: row.id };
  } catch (e) {
    return actionFailure(e, "createExpense");
  }
}

export async function addExpenseCategoryAction(
  orgId: unknown,
  slug: unknown,
  name: unknown,
): Promise<SimpleResult> {
  if (!isUuid(orgId) || typeof slug !== "string" || typeof name !== "string") return bad();
  try {
    const { supabase } = await context(orgId);
    await addExpenseCategory(supabase, orgId, name);
    refresh(slug, "finance");
    return { ok: true };
  } catch (e) {
    const f = actionFailure(e, "addExpenseCategory");
    return { ok: false, formError: f.fieldErrors?.["form"] ?? f.formError };
  }
}

export async function setExpenseCategoryActiveAction(
  orgId: unknown,
  slug: unknown,
  id: unknown,
  active: unknown,
): Promise<SimpleResult> {
  if (!isUuid(orgId) || !isUuid(id) || typeof slug !== "string" || typeof active !== "boolean")
    return bad();
  try {
    const { supabase } = await context(orgId);
    await setExpenseCategoryActive(supabase, orgId, id, active);
    refresh(slug, "finance");
    return { ok: true };
  } catch (e) {
    return actionFailure(e, "setExpenseCategoryActive");
  }
}

// Void (wrong entry) ------------------------------------------------------------
export async function voidEntryAction(
  orgId: unknown,
  slug: unknown,
  kind: unknown,
  id: unknown,
): Promise<SimpleResult> {
  if (!isUuid(orgId) || !isUuid(id) || typeof slug !== "string") return bad();
  if (kind !== "fuel" && kind !== "maintenance" && kind !== "expense" && kind !== "payment")
    return bad();
  try {
    const { supabase } = await context(orgId);
    if (kind === "fuel") await voidFuel(supabase, orgId, id);
    else if (kind === "maintenance") await voidMaintenance(supabase, orgId, id);
    else if (kind === "payment") await voidPayment(supabase, orgId, id);
    else await voidExpense(supabase, orgId, id);
    refresh(slug, kind === "expense" || kind === "payment" ? "finance" : kind);
    if (kind === "payment") revalidatePath(orgPath(slug, "customers"), "layout");
    return { ok: true };
  } catch (e) {
    return actionFailure(e, "voidEntry");
  }
}

// Payments -----------------------------------------------------------------------
const PAY_FIELDS = [
  "customerId",
  "jobId",
  "receivedOn",
  "amount",
  "mode",
  "reference",
  "notes",
] as const;

export async function createPaymentAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<CostResult> {
  if (!isUuid(orgId) || typeof slug !== "string") return bad();
  try {
    const { supabase } = await context(orgId);
    const row = await createPayment(
      supabase,
      orgId,
      pickStrings(values, PAY_FIELDS) as PaymentFormValues,
    );
    refresh(slug, "finance");
    revalidatePath(orgPath(slug, "customers"), "layout");
    revalidatePath(orgPath(slug, "jobs"), "layout");
    return { ok: true, id: row.id };
  } catch (e) {
    return actionFailure(e, "createPayment");
  }
}
