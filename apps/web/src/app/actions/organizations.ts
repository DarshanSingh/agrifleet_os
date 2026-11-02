"use server";

import {
  createOrganization,
  DB_ERROR_MESSAGE_KEYS,
  DbError,
  listMyMemberships,
  updateOrganization,
} from "@agrifleet/db";
import { revalidatePath } from "next/cache";
import { actionFailure, pickStrings, type ActionFailure } from "@/lib/action-helpers";
import { isUuid } from "@/lib/machines-view";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOGIN_PATH, ORG_COOKIE, orgPath } from "@/lib/routes";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

export type CreateOrgResult = {
  ok: false;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

/**
 * Create an organization owned by the signed-in user, then open its dashboard.
 * Input is untrusted: createOrganization() validates it, and the database
 * function validates it again and decides the owner from the session.
 */
export async function createOrganizationAction(values: unknown): Promise<CreateOrgResult> {
  const supabase = await createSupabaseServerClient();
  const user = await getCurrentUser(supabase);
  if (!user) redirect(LOGIN_PATH);

  let slug: string;
  try {
    const org = await createOrganization(
      supabase,
      (typeof values === "object" && values !== null ? values : {}) as Parameters<
        typeof createOrganization
      >[1],
    );
    slug = org.slug;
  } catch (error) {
    if (!(error instanceof DbError)) {
      console.error(
        JSON.stringify({ level: "error", where: "createOrganization", code: "thrown" }),
      );
      return { ok: false, formError: "errors.unknown" };
    }
    if (error.code === "slug_taken") {
      return { ok: false, fieldErrors: { slug: DB_ERROR_MESSAGE_KEYS.slug_taken } };
    }
    if (error.code === "invalid_input" && Object.keys(error.fieldErrors).length > 0) {
      return { ok: false, fieldErrors: { ...error.fieldErrors } };
    }
    if (error.code === "unknown" || error.code === "network") {
      console.error(
        JSON.stringify({
          level: "error",
          where: "createOrganization",
          code: error.sourceCode ?? null,
        }),
      );
    }
    return { ok: false, formError: DB_ERROR_MESSAGE_KEYS[error.code] };
  }

  (await cookies()).set(ORG_COOKIE, slug, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  redirect(orgPath(slug));
}

/** Remember the last business opened. Only stores a slug the caller is a member of. */
export async function rememberOrgAction(slug: unknown): Promise<void> {
  if (typeof slug !== "string" || !/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(slug)) return;
  const jar = await cookies();
  if (jar.get(ORG_COOKIE)?.value === slug) return;
  const supabase = await createSupabaseServerClient();
  if (!(await getCurrentUser(supabase))) return;
  const memberships = await listMyMemberships(supabase).catch(() => []);
  if (!memberships.some((m) => m.slug === slug)) return;
  jar.set(ORG_COOKIE, slug, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

/** Owner/admin edit business details (RLS enforces who). The web address never changes. */
export async function updateOrganizationAction(
  orgId: unknown,
  values: unknown,
): Promise<{ ok: true } | ActionFailure> {
  if (!isUuid(orgId)) return { ok: false, formError: "errors.invalidInput" };
  const supabase = await createSupabaseServerClient();
  if (!(await getCurrentUser(supabase))) redirect(LOGIN_PATH);
  try {
    await updateOrganization(
      supabase,
      orgId,
      pickStrings(values, ["name", "stateCode", "district", "defaultLocale"] as const) as {
        name: string;
      },
    );
    // The business name appears in the header and switcher on every page.
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return actionFailure(e, "updateOrganization");
  }
}
