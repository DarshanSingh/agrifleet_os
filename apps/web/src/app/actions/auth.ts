"use server";

import { isLocale, LOCALE_COOKIE, type Locale } from "@agrifleet/i18n";
import { signInSchema, signUpSchema } from "@agrifleet/validation";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authErrorKey } from "@/lib/auth-errors";
import { LOGIN_PATH, safeNextPath } from "@/lib/routes";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

/**
 * Results returned to forms. All messages are i18n keys; raw Supabase errors
 * and user input are never echoed back or logged.
 */
export type AuthActionResult =
  | { ok: false; formError?: string; fieldErrors?: Record<string, string> }
  | { ok: true; checkEmail: string };

const ONE_YEAR = 60 * 60 * 24 * 365;

function fieldErrorsFrom(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? "form");
    out[field] ??= issue.message;
  }
  return out;
}

async function rememberLocale(locale: Locale) {
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: ONE_YEAR,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

function logAuthFailure(where: string, code: string | undefined, status: number | undefined) {
  // Codes only. Never the email, password or raw message.
  console.error(
    JSON.stringify({ level: "error", where, code: code ?? null, status: status ?? null }),
  );
}

export async function signInAction(values: unknown, next?: unknown): Promise<AuthActionResult> {
  const parsed = signInSchema.safeParse(values);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const key = authErrorKey(error.code, error.status);
    if (key === "errors.unknown" || key === "errors.network") {
      logAuthFailure("signIn", error.code, error.status);
    }
    return { ok: false, formError: key };
  }

  redirect(safeNextPath(typeof next === "string" ? next : null));
}

export async function signUpAction(values: unknown, next?: unknown): Promise<AuthActionResult> {
  const parsed = signUpSchema.safeParse(values);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const { fullName, email, password, preferredLocale } = parsed.data;
  const target = safeNextPath(typeof next === "string" ? next : null);
  const origin = (await headers()).get("origin");
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, preferred_locale: preferredLocale },
      // Supabase only honours this if it's in the project's redirect allow-list.
      ...(origin
        ? { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(target)}` }
        : {}),
    },
  });

  if (error) {
    const key = authErrorKey(error.code, error.status);
    if (key === "errors.unknown" || key === "errors.network") {
      logAuthFailure("signUp", error.code, error.status);
    }
    return { ok: false, formError: key };
  }

  await rememberLocale(preferredLocale);

  // Email confirmation on (cloud): no session yet. Off (local): signed in now.
  // When the email already exists and confirmation is on, Supabase also returns
  // no session, so this screen never reveals whether an account exists.
  if (!data.session) return { ok: true, checkEmail: email };
  redirect(target);
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(LOGIN_PATH);
}

export async function setLocaleAction(locale: unknown): Promise<void> {
  if (!isLocale(locale)) return;
  await rememberLocale(locale);

  // Keep the profile in sync for signed-in users (RLS allows only their own row).
  const supabase = await createSupabaseServerClient();
  const user = await getCurrentUser(supabase);
  if (user) {
    await supabase.from("profiles").update({ preferred_locale: locale }).eq("id", user.id);
  }
}
