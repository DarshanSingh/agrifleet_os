/** Pages a signed-out visitor may open. */
export const AUTH_PAGES = ["/login", "/signup"] as const;

/** Paths that never require a session (auth pages + auth callbacks). */
export function isPublicPath(pathname: string): boolean {
  return (
    AUTH_PAGES.some((p) => pathname === p) || pathname === "/auth" || pathname.startsWith("/auth/")
  );
}

export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.some((p) => pathname === p);
}

export const HOME_PATH = "/";
export const LOGIN_PATH = "/login";

/**
 * Validate a post-login redirect target. Only same-site relative paths are
 * allowed; anything else falls back to home. Prevents open redirects such as
 * ?next=https://evil.example or ?next=//evil.example.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || raw.length > 512) return HOME_PATH;
  if (!raw.startsWith("/")) return HOME_PATH;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return HOME_PATH;
  // eslint-disable-next-line no-control-regex -- reject control characters on purpose
  if (/[\u0000-\u001f\u007f]/.test(raw)) return HOME_PATH;

  try {
    const url = new URL(raw, "http://agrifleet.invalid");
    if (url.origin !== "http://agrifleet.invalid") return HOME_PATH;
    if (isAuthPage(url.pathname)) return HOME_PATH;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return HOME_PATH;
  }
}

/** Login URL that returns the user to where they were going. */
export function loginUrlFor(pathname: string, search: string): string {
  const target = safeNextPath(`${pathname}${search}`);
  return target === HOME_PATH ? LOGIN_PATH : `${LOGIN_PATH}?next=${encodeURIComponent(target)}`;
}
