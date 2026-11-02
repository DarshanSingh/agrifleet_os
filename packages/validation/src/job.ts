import { JOB_STATUSES, parseQuantityThousandths, rupeesToPaise } from "@agrifleet/domain";
import { z } from "zod";
import { optionalNotes, optionalPhone, optionalVillage } from "./customer";
import { MAX_RATE_PAISE } from "./machine";

const clean = (v: string) => v.replace(/\s+/g, " ").trim();
const blank = (v: string) => (v === "" ? undefined : v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const optionalUuid = (error: string) =>
  z.string().transform(blank).pipe(z.string().regex(UUID, { error }).optional()).optional();

/**
 * Job form (web and mobile). Inputs are strings as typed; output has the
 * quantity as a number with ≤3 decimals and the rate in integer paise.
 * Mirrors migration 0007. The amount is never sent: the database computes it.
 */
export const jobSchema = z
  .object({
    /** Client-generated UUID for offline entries; omitted on the web. */
    id: optionalUuid("errors.invalidInput"),
    customerId: optionalUuid("validation.job.customer.invalid"),
    farmerName: z
      .string()
      .transform(clean)
      .transform(blank)
      .pipe(
        z
          .string()
          .min(2, { error: "validation.job.farmer.tooShort" })
          .max(80, { error: "validation.job.farmer.tooLong" })
          .optional(),
      )
      .optional(),
    farmerPhone: optionalPhone,
    village: optionalVillage,
    machineId: z
      .string({ error: "validation.job.machine.required" })
      .regex(UUID, { error: "validation.job.machine.required" }),
    operatorId: optionalUuid("validation.job.operator.invalid"),
    unitId: optionalUuid("validation.job.unit.invalid"),
    quantity: z.string().trim().transform(blank).optional(),
    rate: z.string().trim().transform(blank).optional(),
    baleCount: z
      .string()
      .trim()
      .transform(blank)
      .pipe(
        z
          .string()
          .regex(/^\d{1,7}$/, { error: "validation.job.bales.invalid" })
          .transform(Number)
          .pipe(z.number().max(1_000_000, { error: "validation.job.bales.invalid" }))
          .optional(),
      )
      .optional(),
    status: z.enum(JOB_STATUSES, { error: "validation.job.status.invalid" }).default("booked"),
    workDate: z
      .string({ error: "validation.job.date.invalid" })
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "validation.job.date.invalid" })
      .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), {
        error: "validation.job.date.invalid",
      }),
    notes: optionalNotes,
    /** ISO time the entry was made on the phone (offline). */
    clientCreatedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .transform((v, ctx) => {
    let quantity: number | undefined;
    if (v.quantity !== undefined) {
      const q = parseQuantityThousandths(v.quantity);
      if (q === null) {
        ctx.addIssue({
          code: "custom",
          path: ["quantity"],
          message: "validation.job.quantity.invalid",
        });
        return z.NEVER;
      }
      quantity = q / 1000;
    }
    let ratePaise: number | undefined;
    if (v.rate !== undefined) {
      const p = rupeesToPaise(v.rate);
      if (p === null || p > MAX_RATE_PAISE) {
        ctx.addIssue({
          code: "custom",
          path: ["rate"],
          message: "validation.machine.rate.invalid",
        });
        return z.NEVER;
      }
      ratePaise = p;
    }
    if (v.customerId === undefined && v.farmerName === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["farmerName"],
        message: "validation.job.farmer.required",
      });
      return z.NEVER;
    }
    if (v.status === "done" && quantity === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "validation.job.quantity.requiredWhenDone",
      });
      return z.NEVER;
    }
    const { quantity: _q, rate: _r, ...rest } = v;
    return {
      ...rest,
      ...(quantity !== undefined ? { quantity } : {}),
      ...(ratePaise !== undefined ? { ratePaise } : {}),
    };
  });

export type JobFormValues = z.input<typeof jobSchema>;
export type JobInput = z.output<typeof jobSchema>;

/** Operator updating their own job: status forward + what they measured. */
export const jobProgressSchema = z
  .object({
    status: z.enum(["in_progress", "done"], { error: "validation.job.status.invalid" }),
    quantity: z.string().trim().transform(blank).optional(),
    baleCount: z
      .string()
      .trim()
      .transform(blank)
      .pipe(
        z
          .string()
          .regex(/^\d{1,7}$/, { error: "validation.job.bales.invalid" })
          .transform(Number)
          .optional(),
      )
      .optional(),
    notes: optionalNotes,
  })
  .transform((v, ctx) => {
    let quantity: number | undefined;
    if (v.quantity !== undefined) {
      const q = parseQuantityThousandths(v.quantity);
      if (q === null) {
        ctx.addIssue({
          code: "custom",
          path: ["quantity"],
          message: "validation.job.quantity.invalid",
        });
        return z.NEVER;
      }
      quantity = q / 1000;
    }
    if (v.status === "done" && quantity === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "validation.job.quantity.requiredWhenDone",
      });
      return z.NEVER;
    }
    const { quantity: _q, ...rest } = v;
    return { ...rest, ...(quantity !== undefined ? { quantity } : {}) };
  });

export type JobProgressValues = z.input<typeof jobProgressSchema>;
export type JobProgressInput = z.output<typeof jobProgressSchema>;

export const JOB_VALIDATION_KEYS = [
  "validation.job.customer.invalid",
  "validation.job.farmer.required",
  "validation.job.farmer.tooShort",
  "validation.job.farmer.tooLong",
  "validation.job.machine.required",
  "validation.job.operator.invalid",
  "validation.job.unit.invalid",
  "validation.job.unit.required",
  "validation.job.bales.invalid",
  "validation.job.status.invalid",
  "validation.job.date.invalid",
  "validation.job.quantity.invalid",
  "validation.job.quantity.requiredWhenDone",
] as const;
