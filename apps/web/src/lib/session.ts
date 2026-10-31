import "server-only";
import { listMyMemberships, type AgriFleetClient, type Membership } from "@agrifleet/db";
import { redirect } from "next/navigation";
import { cache } from "react";
import { LOGIN_PATH } from "@/lib/routes";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

export interface SessionContext {
  supabase: AgriFleetClient;
  user: { id: string; email: string | null };
  /** null when the memberships request failed (show an error state, don't guess). */
  memberships: readonly Membership[] | null;
}

/**
 * Verified user + their memberships, loaded once per request (React cache),
 * so layouts and pages share one round trip. Redirects to /login when signed out.
 */
export const getSessionContext = cache(async (): Promise<SessionContext> => {
  const supabase = await createSupabaseServerClient();
  const user = await getCurrentUser(supabase);
  if (!user) redirect(LOGIN_PATH);

  const memberships = await listMyMemberships(supabase).catch(() => null);
  return { supabase, user, memberships };
});
