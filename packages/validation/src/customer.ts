import { normaliseIndianPhone } from "@agrifleet/domain";
import { z } from "zod";

const clean = (v: string) => v.replace(/\s+/g, " ").trim();
const blank = (v: string) => (v === "" ? undefined : v);

/** Optional Indian mobile; output is E.164 (+91XXXXXXXXXX). Shared by customers and jobs. */
export const optionalPhone = z
  .string()
  .trim()
  .transform(blank)
  .pipe(
    z
      .string()
      .transform((v, ctx) => {
        const p = normaliseIndianPhone(v);
        if (!p) {
          ctx.addIssue({ code: "custom", message: "validation.phone.invalid" });
          return z.NEVER;
        }
        return p;
      })
      .optional(),
  )
  .optional();

export const optionalVillage = z
  .string()
  .transform(clean)
  .pipe(z.string().max(60, { error: "validation.village.tooLong" }))
  .transform(blank)
  .optional();

export const optionalNotes = z
  .string()
  .transform((v) => v.trim())
  .pipe(z.string().max(500, { error: "validation.notes.tooLong" }))
  .transform(blank)
  .optional();

export const personName = (prefix: string) =>
  z
    .string({ error: `${prefix}.required` })
    .transform(clean)
    .pipe(
      z
        .string()
        .min(1, { error: `${prefix}.required` })
        .min(2, { error: `${prefix}.tooShort` })
        .max(80, { error: `${prefix}.tooLong` }),
    );

export const customerSchema = z.object({
  name: personName("validation.customer.name"),
  phone: optionalPhone,
  village: optionalVillage,
  notes: optionalNotes,
});

export type CustomerFormValues = z.input<typeof customerSchema>;
export type CustomerInput = z.output<typeof customerSchema>;

export const CUSTOMER_VALIDATION_KEYS = [
  "validation.customer.name.required",
  "validation.customer.name.tooShort",
  "validation.customer.name.tooLong",
  "validation.phone.invalid",
  "validation.village.tooLong",
  "validation.notes.tooLong",
] as const;
