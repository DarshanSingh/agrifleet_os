import { z } from "zod";
import { LOCALES } from "./organization";

/**
 * Sign-up / sign-in validation shared by web, mobile and server actions.
 * Password rules match supabase/config.toml (min 8, letters + digits). The cloud
 * project must be configured the same way (docs/ENV.md).
 */

export const PASSWORD_MIN = 8;
/** bcrypt, used by Supabase Auth, ignores bytes beyond 72. */
export const PASSWORD_MAX = 72;

const email = z
  .string({ error: "validation.auth.email.required" })
  .transform((v) => v.trim().toLowerCase())
  .pipe(
    z
      .string()
      .min(1, { error: "validation.auth.email.required" })
      .max(254, { error: "validation.auth.email.invalid" })
      .pipe(z.email({ error: "validation.auth.email.invalid" })),
  );

const newPassword = z
  .string({ error: "validation.auth.password.required" })
  .min(PASSWORD_MIN, { error: "validation.auth.password.tooShort" })
  .max(PASSWORD_MAX, { error: "validation.auth.password.tooLong" })
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
    error: "validation.auth.password.weak",
  });

export const signInSchema = z.object({
  email,
  password: z
    .string({ error: "validation.auth.password.required" })
    .min(1, { error: "validation.auth.password.required" })
    .max(PASSWORD_MAX, { error: "validation.auth.password.tooLong" }),
});

export const signUpSchema = z.object({
  fullName: z
    .string({ error: "validation.auth.fullName.required" })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(2, { error: "validation.auth.fullName.tooShort" })
        .max(120, { error: "validation.auth.fullName.tooLong" }),
    ),
  email,
  password: newPassword,
  preferredLocale: z.enum(LOCALES, { error: "validation.org.locale.invalid" }).default("hi"),
});

export type SignInFormValues = z.input<typeof signInSchema>;
export type SignInInput = z.output<typeof signInSchema>;
export type SignUpFormValues = z.input<typeof signUpSchema>;
export type SignUpInput = z.output<typeof signUpSchema>;

/** Every i18n key this module can emit (checked against the catalogs in tests). */
export const AUTH_VALIDATION_KEYS = [
  "validation.auth.email.required",
  "validation.auth.email.invalid",
  "validation.auth.password.required",
  "validation.auth.password.tooShort",
  "validation.auth.password.tooLong",
  "validation.auth.password.weak",
  "validation.auth.fullName.required",
  "validation.auth.fullName.tooShort",
  "validation.auth.fullName.tooLong",
] as const;
