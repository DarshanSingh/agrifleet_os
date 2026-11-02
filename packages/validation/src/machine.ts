import { MACHINE_STATUSES, normaliseRegistration, rupeesToPaise } from "@agrifleet/domain";
import { z } from "zod";

const clean = (v: string) => v.replace(/\s+/g, " ").trim();
const blankToUndefined = (v: string) => (v === "" ? undefined : v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Max default rate: ₹10,00,000 per unit (matches the DB check of 100,000,000 paise). */
export const MAX_RATE_PAISE = 100_000_000;

/**
 * Add/edit machine form. Inputs are strings (as typed); output is clean data
 * with the rate in integer paise. Mirrors migration 0006 constraints.
 */
export const machineSchema = z
  .object({
    name: z
      .string({ error: "validation.machine.name.required" })
      .transform(clean)
      .pipe(
        z
          .string()
          .min(2, { error: "validation.machine.name.tooShort" })
          .max(80, { error: "validation.machine.name.tooLong" }),
      ),
    categoryId: z
      .string({ error: "validation.machine.category.required" })
      .regex(UUID, { error: "validation.machine.category.required" }),
    registrationNo: z
      .string()
      .transform(normaliseRegistration)
      .transform(blankToUndefined)
      .pipe(
        z
          .string()
          .regex(/^[A-Z0-9]{4,12}$/, { error: "validation.machine.registration.invalid" })
          .optional(),
      )
      .optional(),
    makeModel: z
      .string()
      .transform(clean)
      .pipe(z.string().max(60, { error: "validation.machine.makeModel.tooLong" }))
      .transform(blankToUndefined)
      .optional(),
    yearOfPurchase: z
      .string()
      .trim()
      .transform(blankToUndefined)
      .pipe(
        z
          .string()
          .regex(/^\d{4}$/, { error: "validation.machine.year.invalid" })
          .transform(Number)
          .pipe(
            z
              .number()
              .min(1950, { error: "validation.machine.year.invalid" })
              .max(new Date().getFullYear() + 1, { error: "validation.machine.year.invalid" }),
          )
          .optional(),
      )
      .optional(),
    status: z
      .enum(MACHINE_STATUSES, { error: "validation.machine.status.invalid" })
      .default("active"),
    defaultUnitId: z
      .string()
      .transform(blankToUndefined)
      .pipe(z.string().regex(UUID, { error: "validation.machine.unit.invalid" }).optional())
      .optional(),
    defaultRate: z.string().trim().transform(blankToUndefined).optional(),
    notes: z
      .string()
      .transform((v) => v.trim())
      .pipe(z.string().max(500, { error: "validation.machine.notes.tooLong" }))
      .transform(blankToUndefined)
      .optional(),
  })
  .transform((v, ctx) => {
    let defaultRatePaise: number | undefined;
    if (v.defaultRate !== undefined) {
      const p = rupeesToPaise(v.defaultRate);
      if (p === null || p > MAX_RATE_PAISE) {
        ctx.addIssue({
          code: "custom",
          path: ["defaultRate"],
          message: "validation.machine.rate.invalid",
        });
        return z.NEVER;
      }
      defaultRatePaise = p;
    }
    if (defaultRatePaise !== undefined && v.defaultUnitId === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultUnitId"],
        message: "validation.machine.unit.requiredForRate",
      });
      return z.NEVER;
    }
    const { defaultRate: _ignored, ...rest } = v;
    return { ...rest, ...(defaultRatePaise !== undefined ? { defaultRatePaise } : {}) };
  });

export type MachineFormValues = z.input<typeof machineSchema>;
export type MachineInput = z.output<typeof machineSchema>;

/** Custom category or unit name. */
export const catalogNameSchema = z
  .string({ error: "validation.catalog.name.required" })
  .transform(clean)
  .pipe(
    z
      .string()
      .min(1, { error: "validation.catalog.name.required" })
      .max(30, { error: "validation.catalog.name.tooLong" }),
  );

export const MACHINE_VALIDATION_KEYS = [
  "validation.machine.name.required",
  "validation.machine.name.tooShort",
  "validation.machine.name.tooLong",
  "validation.machine.category.required",
  "validation.machine.registration.invalid",
  "validation.machine.makeModel.tooLong",
  "validation.machine.year.invalid",
  "validation.machine.status.invalid",
  "validation.machine.unit.invalid",
  "validation.machine.unit.requiredForRate",
  "validation.machine.rate.invalid",
  "validation.machine.notes.tooLong",
  "validation.catalog.name.required",
  "validation.catalog.name.tooLong",
] as const;
