import type { Database } from "@agrifleet/db";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

export type SessionState = "signed_in" | "signed_out" | "unknown";

/** Supabase auth cookies are named sb-<project-ref>-auth-token(.N). */
function hasAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
}

/**
 * Refresh the session cookie (if any) and report whether the caller is signed in.
 * - No auth cookie: no network call at all (fast on slow connections).
 * - Auth server unreachable: "unknown", so a signed-in user is not bounced to
 *   the login page during an outage. Pages still verify the user themselves.
 */
export async function updateSession(
  request: NextRequest,
): Promise<{ response: NextResponse; session: SessionState }> {
  let response = NextResponse.next({ request });
  if (!hasAuthCookie(request)) return { response, session: "signed_out" };

  const env = getSupabaseEnv();
  const supabase = createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Cache-Control: no-store etc., so a CDN never serves one user's session to another.
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  try {
    const { data, error } = await supabase.auth.getClaims();
    if (data?.claims.sub) return { response, session: "signed_in" };
    if (error && (error.status === undefined || error.status === 0 || error.status >= 500)) {
      return { response, session: "unknown" };
    }
    return { response, session: "signed_out" };
  } catch {
    return { response, session: "unknown" };
  }
}

/** Redirect while keeping any refreshed auth cookies and cache headers. */
export function redirectWithSession(from: NextResponse, to: URL): NextResponse {
  const redirect = NextResponse.redirect(to);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}
