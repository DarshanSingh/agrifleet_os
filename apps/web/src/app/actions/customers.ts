"use server";

import { createCustomer, setCustomerActive, updateCustomer } from "@agrifleet/db";
import { revalidatePath } from "next/cache";
import { actionClient, actionFailure, pickStrings, type ActionFailure } from "@/lib/action-helpers";
import { isUuid } from "@/lib/machines-view";
import { orgPath } from "@/lib/routes";

/** Customer actions. RLS limits writes to owner/admin/fleet manager. No names or phones are logged. */

export type CustomerResult = { ok: true; id: string } | ActionFailure;

const FIELDS = ["name", "phone", "village", "notes"] as const;
const refresh = (slug: string) => revalidatePath(orgPath(slug, "customers"), "layout");

export async function createCustomerAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<CustomerResult> {
  if (!isUuid(orgId) || typeof slug !== "string")
    return { ok: false, formError: "errors.invalidInput" };
  try {
    const { supabase } = await actionClient();
    const c = await createCustomer(
      supabase,
      orgId,
      pickStrings(values, FIELDS) as { name: string },
    );
    refresh(slug);
    return { ok: true, id: c.id };
  } catch (e) {
    return actionFailure(e, "createCustomer");
  }
}

export async function updateCustomerAction(
  orgId: unknown,
  slug: unknown,
  id: unknown,
  values: unknown,
): Promise<CustomerResult> {
  if (!isUuid(orgId) || !isUuid(id) || typeof slug !== "string")
    return { ok: false, formError: "errors.invalidInput" };
  try {
    const { supabase } = await actionClient();
    const c = await updateCustomer(
      supabase,
      orgId,
      id,
      pickStrings(values, FIELDS) as { name: string },
    );
    refresh(slug);
    return { ok: true, id: c.id };
  } catch (e) {
    return actionFailure(e, "updateCustomer");
  }
}

export async function setCustomerActiveAction(
  orgId: unknown,
  slug: unknown,
  id: unknown,
  active: unknown,
): Promise<{ ok: true } | ActionFailure> {
  if (!isUuid(orgId) || !isUuid(id) || typeof slug !== "string" || typeof active !== "boolean") {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    const { supabase } = await actionClient();
    await setCustomerActive(supabase, orgId, id, active);
    refresh(slug);
    return { ok: true };
  } catch (e) {
    return actionFailure(e, "setCustomerActive");
  }
}
