import { z } from "zod";

/**
 * Validation for creating an organization.
 *
 * These rules mirror the checks inside public.create_organization() and the
 * organizations table constraints (migrations 0001/0002). The database stays
 * the final authority; this schema gives users instant, translated feedback.
 *
 * Error messages are i18n keys resolved by packages/i18n.
 */

export const LOCALES = ["en", "hi"] as const;
export type Locale = (typeof LOCALES)[number];

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/;

/** Collapse internal whitespace and trim, the way people type names on phones. */
const cleanText = (value: string) => value.replace(/\s+/g, " ").trim();

const optionalText = (max: number, tooLongKey: string) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(max, { error: tooLongKey }))
    .transform((v) => (v === "" ? undefined : v))
    .optional();

export const createOrganizationSchema = z.object({
  name: z
    .string({ error: "validation.org.name.required" })
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(2, { error: "validation.org.name.tooShort" })
        .max(120, { error: "validation.org.name.tooLong" }),
    ),

  slug: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .transform((v) => (v === "" ? undefined : v))
    .pipe(z.string().regex(SLUG_PATTERN, { error: "validation.org.slug.invalid" }).optional())
    .optional(),

  stateCode: z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .transform((v) => (v === "" ? undefined : v))
    .pipe(
      z
        .string()
        .regex(/^[A-Z]{2}$/, { error: "validation.org.stateCode.invalid" })
        .optional(),
    )
    .optional(),

  district: optionalText(80, "validation.org.district.tooLong"),

  defaultLocale: z.enum(LOCALES, { error: "validation.org.locale.invalid" }).default("hi"),
});

/** Every i18n key this module can emit (checked against the catalogs in tests). */
export const ORG_VALIDATION_KEYS = [
  "validation.org.name.required",
  "validation.org.name.tooShort",
  "validation.org.name.tooLong",
  "validation.org.slug.invalid",
  "validation.org.stateCode.invalid",
  "validation.org.district.tooLong",
  "validation.org.locale.invalid",
] as const;

/** What a form collects (all optional fields may be blank strings). */
export type CreateOrganizationFormValues = z.input<typeof createOrganizationSchema>;
/** Clean values ready to send to the database. */
export type CreateOrganizationInput = z.output<typeof createOrganizationSchema>;

/** Editing an existing business: same rules, but the web address can't change. */
export const updateOrganizationSchema = createOrganizationSchema.omit({ slug: true });
export type UpdateOrganizationFormValues = z.input<typeof updateOrganizationSchema>;
export type UpdateOrganizationInput = z.output<typeof updateOrganizationSchema>;
