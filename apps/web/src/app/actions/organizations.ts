"use server";

import { createOrganization, DB_ERROR_MESSAGE_KEYS, DbError } from "@agrifleet/db";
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
