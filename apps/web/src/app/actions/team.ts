"use server";

import {
  acceptInvitation,
  changeMemberRole,
  createInvitation,
  DB_ERROR_MESSAGE_KEYS,
  DbError,
  removeMember,
  revokeInvitation,
  setMemberStatus,
} from "@agrifleet/db";
import { isOrgRole } from "@agrifleet/domain";
import { INVITE_TOKEN_PATTERN } from "@agrifleet/validation";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { LOGIN_PATH, ORG_COOKIE, orgPath } from "@/lib/routes";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

/**
 * Team actions. The database functions decide who may do what (role rules,
 * self-protection, last owner); these actions only validate shape, call them,
 * and translate failures into i18n keys. Nothing here logs names or tokens.
 */

export type TeamResult =
  { ok: true } | { ok: false; formError: string; fieldErrors?: Record<string, string> };

export type InviteResult =
  | { ok: true; link: string; expiresAt: string }
  | { ok: false; formError?: string; fieldErrors?: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    return Object.keys(error.fieldErrors).length > 0
      ? {
          ok: false,
          formError: DB_ERROR_MESSAGE_KEYS[error.code],
          fieldErrors: { ...error.fieldErrors },
        }
      : { ok: false, formError: DB_ERROR_MESSAGE_KEYS[error.code] };
  }
  console.error(JSON.stringify({ level: "error", where, code: "thrown" }));
  return { ok: false, formError: "errors.unknown" };
}

const refresh = (slug: string) => revalidatePath(orgPath(slug, "settings/members"));

export async function createInviteAction(
  orgId: unknown,
  slug: unknown,
  values: unknown,
): Promise<InviteResult> {
  if (typeof orgId !== "string" || !UUID.test(orgId) || typeof slug !== "string") {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    const supabase = await client();
    const invite = await createInvitation(
      supabase,
      orgId,
      (typeof values === "object" && values !== null ? values : {}) as Parameters<
        typeof createInvitation
      >[2],
    );
    const origin = (await headers()).get("origin") ?? "";
    refresh(slug);
    return { ok: true, link: `${origin}/join/${invite.token}`, expiresAt: invite.expiresAt };
  } catch (e) {
    return failure(e, "createInvite");
  }
}

export async function revokeInviteAction(
  invitationId: unknown,
  slug: unknown,
): Promise<TeamResult> {
  if (typeof invitationId !== "string" || !UUID.test(invitationId) || typeof slug !== "string") {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    await revokeInvitation(await client(), invitationId);
    refresh(slug);
    return { ok: true };
  } catch (e) {
    return failure(e, "revokeInvite");
  }
}

export async function changeRoleAction(
  memberId: unknown,
  role: unknown,
  slug: unknown,
): Promise<TeamResult> {
  if (
    typeof memberId !== "string" ||
    !UUID.test(memberId) ||
    !isOrgRole(role) ||
    typeof slug !== "string"
  ) {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    await changeMemberRole(await client(), memberId, role);
    refresh(slug);
    return { ok: true };
  } catch (e) {
    return failure(e, "changeRole");
  }
}

export async function setStatusAction(
  memberId: unknown,
  status: unknown,
  slug: unknown,
): Promise<TeamResult> {
  if (
    typeof memberId !== "string" ||
    !UUID.test(memberId) ||
    (status !== "active" && status !== "suspended") ||
    typeof slug !== "string"
  ) {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    await setMemberStatus(await client(), memberId, status);
    refresh(slug);
    return { ok: true };
  } catch (e) {
    return failure(e, "setStatus");
  }
}

export async function removeMemberAction(memberId: unknown, slug: unknown): Promise<TeamResult> {
  if (typeof memberId !== "string" || !UUID.test(memberId) || typeof slug !== "string") {
    return { ok: false, formError: "errors.invalidInput" };
  }
  try {
    await removeMember(await client(), memberId);
    refresh(slug);
    return { ok: true };
  } catch (e) {
    return failure(e, "removeMember");
  }
}

export async function acceptInviteAction(token: unknown): Promise<TeamResult> {
  if (typeof token !== "string" || !INVITE_TOKEN_PATTERN.test(token)) {
    return { ok: false, formError: "join.status.invalid" };
  }
  let slug: string;
  try {
    slug = (await acceptInvitation(await client(), token)).slug;
  } catch (e) {
    if (e instanceof DbError && e.code === "not_found")
      return { ok: false, formError: "join.status.invalid" };
    return failure(e, "acceptInvite");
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
