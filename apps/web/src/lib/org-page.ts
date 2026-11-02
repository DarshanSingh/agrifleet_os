import "server-only";
import { hasPermission, type Permission } from "@agrifleet/domain";
import { notFound } from "next/navigation";
import { getOrgContext } from "@/lib/org-context";
import { getSessionContext } from "@/lib/session";

/** Membership + permission check for a page under /o/<slug>. No permission -> 404. */
export async function orgPage(slug: string, permission: Permission) {
  const { membership } = await getOrgContext(slug);
  if (!hasPermission(membership.role, permission)) notFound();
  const { supabase, user } = await getSessionContext();
  return {
    membership,
    supabase,
    userId: user.id,
    can: (p: Permission) => hasPermission(membership.role, p),
  };
}

/** null on failure, so pages render an error state instead of crashing. */
export const safe = <T>(p: Promise<T>): Promise<T | null> =>
  p.then(
    (d) => d,
    () => null,
  );

/** Only same-org relative paths may be used as a return target. */
export function safeReturnTo(slug: string, raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  return raw.startsWith(`/o/${slug}/`) && !raw.includes("//") && !raw.includes("\\")
    ? raw
    : undefined;
}

/** Like orgPage, but any one of the permissions is enough (e.g. view or log). */
export async function orgPageAny(slug: string, permissions: readonly Permission[]) {
  const { membership } = await getOrgContext(slug);
  if (!permissions.some((p) => hasPermission(membership.role, p))) notFound();
  const { supabase, user } = await getSessionContext();
  return {
    membership,
    supabase,
    userId: user.id,
    can: (p: Permission) => hasPermission(membership.role, p),
  };
}
