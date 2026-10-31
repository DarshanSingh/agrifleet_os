import "server-only";
import type { AgriFleetClient, Database } from "@agrifleet/db";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Create one per request. Uses the publishable key; RLS does the authorization.
 */
export async function createSupabaseServerClient(): Promise<AgriFleetClient> {
  const env = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components can't write cookies. The proxy refreshes the
          // session on every request, so this is safe to ignore here.
        }
      },
    },
  });
}

/** The verified identity of the caller, or null. Verifies the JWT; never trusts a cookie blindly. */
export async function getCurrentUser(
  client: AgriFleetClient,
): Promise<{ id: string; email: string | null } | null> {
  const { data, error } = await client.auth.getClaims();
  if (error || !data?.claims.sub) return null;
  const email = typeof data.claims["email"] === "string" ? data.claims["email"] : null;
  return { id: data.claims.sub, email };
}
