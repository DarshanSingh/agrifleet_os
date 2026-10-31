/**
 * Validation for the only two Supabase values a client app may hold:
 * the project URL and the publishable (anon) key.
 *
 * Apps read their own prefixed variables (NEXT_PUBLIC_*, EXPO_PUBLIC_*) and pass
 * the raw strings here. Bundlers inline those variables only when referenced by
 * their literal names, so the lookup must stay in each app.
 *
 * Error messages never include the key itself.
 */

export interface PublicSupabaseEnv {
  readonly url: string;
  readonly publishableKey: string;
}

export interface RawPublicSupabaseEnv {
  readonly url: string | undefined;
  readonly publishableKey: string | undefined;
}

export class SupabaseEnvError extends Error {
  override readonly name = "SupabaseEnvError";
}

const PRIVATE_HOST =
  /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

/** http is allowed only for local development hosts (Mac, LAN IP for a phone on Wi-Fi). */
function checkUrl(raw: string, source: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SupabaseEnvError(`${source}: Supabase URL is not a valid URL.`);
  }
  if (url.protocol === "https:") return url.origin;
  if (url.protocol === "http:" && PRIVATE_HOST.test(url.hostname)) return url.origin;
  throw new SupabaseEnvError(
    `${source}: Supabase URL must use https (http is allowed only for local development hosts).`,
  );
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json: unknown = JSON.parse(globalThis.atob(padded));
    return typeof json === "object" && json !== null ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Accepts `sb_publishable_...` keys and legacy anon JWTs.
 * Rejects secret keys and legacy service-role JWTs, which bypass RLS and must
 * never ship to a browser or phone.
 */
function checkKey(raw: string, source: string): string {
  const key = raw.trim();
  const forbidden = new SupabaseEnvError(
    `${source}: this is a secret/admin key. Apps may only use the publishable (anon) key.`,
  );

  if (key.startsWith("sb_secret_")) throw forbidden;
  if (key.startsWith("sb_publishable_")) return key;

  const payload = decodeJwtPayload(key);
  if (payload) {
    // The admin JWT carries this role claim; it is a value check, not a key reference.
    // eslint-disable-next-line no-restricted-syntax
    if (payload["role"] === "service_role") throw forbidden;
    if (payload["role"] === "anon") return key;
  }

  const hint = payload
    ? "it is a token, but not an anon token"
    : key.split(".").length === 3
      ? "it looks like a token but could not be read (cut off or a line break?)"
      : /\s|["']/.test(key)
        ? "it contains spaces or quotes"
        : `it is ${key.length} characters and starts with neither sb_publishable_ nor eyJ`;
  throw new SupabaseEnvError(
    `${source}: Supabase key is not a recognised publishable or anon key (${hint}). ` +
      "Locally, run `pnpm web:env` to fill it in automatically.",
  );
}

/**
 * Validate the public Supabase settings. Throws SupabaseEnvError with a message
 * naming `source` (e.g. "apps/web .env.local") so misconfiguration is obvious.
 */
export function parsePublicSupabaseEnv(
  raw: RawPublicSupabaseEnv,
  source: string,
): PublicSupabaseEnv {
  const url = raw.url?.trim() ?? "";
  const publishableKey = raw.publishableKey?.trim() ?? "";
  const missing = [
    url ? null : "Supabase URL",
    publishableKey ? null : "Supabase publishable key",
  ].filter((m): m is string => m !== null);

  if (missing.length > 0) {
    throw new SupabaseEnvError(`${source}: missing ${missing.join(" and ")}. See docs/ENV.md.`);
  }

  return {
    url: checkUrl(url, source),
    publishableKey: checkKey(publishableKey, source),
  };
}
