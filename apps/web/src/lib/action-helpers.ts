import "server-only";
import { DB_ERROR_MESSAGE_KEYS, DbError } from "@agrifleet/db";
import { redirect } from "next/navigation";
import { LOGIN_PATH } from "@/lib/routes";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

export type ActionFailure = { ok: false; formError: string; fieldErrors?: Record<string, string> };

/** Signed-in Supabase client for a server action (signed out -> login). */
export async function actionClient() {
  const supabase = await createSupabaseServerClient();
  const user = await getCurrentUser(supabase);
  if (!user) redirect(LOGIN_PATH);
  return { supabase, userId: user.id };
}

/** DbError -> i18n keys. Logs only error codes, never user input. */
export function actionFailure(error: unknown, where: string): ActionFailure {
  if (error instanceof DbError) {
    if (error.code === "unknown" || error.code === "network") {
      console.error(JSON.stringify({ level: "error", where, code: error.sourceCode ?? null }));
    }
    const formError = DB_ERROR_MESSAGE_KEYS[error.code];
    return Object.keys(error.fieldErrors).length > 0
      ? { ok: false, formError, fieldErrors: { ...error.fieldErrors } }
      : { ok: false, formError };
  }
  console.error(JSON.stringify({ level: "error", where, code: "thrown" }));
  return { ok: false, formError: "errors.unknown" };
}

/** Keep only the named string fields of an untrusted object. */
export function pickStrings<K extends string>(
  raw: unknown,
  keys: readonly K[],
): Partial<Record<K, string>> {
  const src = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Partial<Record<K, string>> = {};
  for (const k of keys) {
    const v = src[k];
    if (typeof v === "string") out[k] = v;
  }
  return out;
}
