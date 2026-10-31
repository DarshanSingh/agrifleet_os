import { NextResponse, type NextRequest } from "next/server";
import {
  HOME_PATH,
  isAuthPage,
  isPublicPath,
  loginUrlFor,
  ORG_COOKIE,
  orgSlugFromPath,
} from "@/lib/routes";
import { redirectWithSession, updateSession } from "@/lib/supabase/proxy";

/**
 * Runs before every page request:
 * 1. refreshes the Supabase session cookie,
 * 2. sends signed-out visitors to /login (remembering where they were going),
 * 3. sends signed-in users away from /login and /signup.
 *
 * This is a convenience layer. Every page and action still verifies the user,
 * and RLS in the database is the real security boundary.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const { response, session } = await updateSession(request);

  if (session === "signed_out" && !isPublicPath(pathname)) {
    return redirectWithSession(response, new URL(loginUrlFor(pathname, search), request.url));
  }

  if (session === "signed_in" && isAuthPage(pathname)) {
    return redirectWithSession(response, new URL(HOME_PATH, request.url));
  }

  // Remember the last business opened so "/" returns to it. Only a slug;
  // the page itself checks membership before showing anything.
  const slug = orgSlugFromPath(pathname);
  if (slug && session === "signed_in" && request.cookies.get(ORG_COOKIE)?.value !== slug) {
    response.cookies.set(ORG_COOKIE, slug, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }

  return response ?? NextResponse.next();
}

export const config = {
  matcher: [
    // Everything except Next internals and static files.
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)",
  ],
};
