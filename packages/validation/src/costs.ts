import {
  MAINTENANCE_KINDS,
  MAINTENANCE_STATUSES,
  parseDecimal,
  PAYMENT_MODES,
  rupeesToPaise,
} from "@agrifleet/domain";
import { z } from "zod";
import { optionalNotes } from "./customer";

const blank = (v: string) => (v === "" ? undefined : v);
const clean = (v: string) => v.replace(/\s+/g, " ").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const optionalUuid = (error: string) =>
  z.string().transform(blank).pipe(z.string().regex(UUID, { error }).optional()).optional();
const date = (error: string) =>
  z
    .string({ error })
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error })
    .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), { error });
const optionalText = (max: number, error: string) =>
  z.string().transform(clean).pipe(z.string().max(max, { error })).transform(blank).optional();

/** Rupees text -> paise with an upper bound; `required` decides whether blank is allowed. */
const money = (maxPaise: number, error: string, required: boolean) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") {
        if (required) ctx.addIssue({ code: "custom", message: error });
        return undefined;
      }
      const p = rupeesToPaise(v);
      if (p === null || p > maxPaise || (required && p === 0)) {
        ctx.addIssue({ code: "custom", message: error });
        return z.NEVER;
      }
      return p;
    });

const decimal = (
  opts: { decimals: number; max: number; positive?: boolean },
  error: string,
  required: boolean,
) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") {
        if (required) ctx.addIssue({ code: "custom", message: error });
        return undefined;
      }
      const n = parseDecimal(v, opts);
      if (n === null) {
        ctx.addIssue({ code: "custom", message: error });
        return z.NEVER;
      }
      return n;
    });

// -----------------------------------------------------------------------------
// Diesel
// -----------------------------------------------------------------------------
export const fuelSchema = z.object({
  id: optionalUuid("errors.invalidInput"),
  machineId: z
    .string({ error: "validation.job.machine.required" })
    .regex(UUID, { error: "validation.job.machine.required" }),
  operatorId: optionalUuid("validation.job.operator.invalid"),
  filledOn: date("validation.job.date.invalid"),
  litres: decimal(
    { decimals: 2, max: 5000, positive: true },
    "validation.fuel.litres.invalid",
    true,
  ),
  amount: money(10_000_000, "validation.fuel.amount.invalid", false).optional(),
  meterReading: decimal(
    { decimals: 1, max: 10_000_000 },
    "validation.fuel.meter.invalid",
    false,
  ).optional(),
  station: optionalText(60, "validation.fuel.station.tooLong"),
  notes: optionalNotes,
  clientCreatedAt: z.iso.datetime({ offset: true }).optional(),
});
export type FuelFormValues = z.input<typeof fuelSchema>;
export type FuelInput = z.output<typeof fuelSchema>;

// -----------------------------------------------------------------------------
// Maintenance
// -----------------------------------------------------------------------------
export const maintenanceSchema = z
  .object({
    id: optionalUuid("errors.invalidInput"),
    machineId: z
      .string({ error: "validation.job.machine.required" })
      .regex(UUID, { error: "validation.job.machine.required" }),
    kind: z
      .enum(MAINTENANCE_KINDS, { error: "validation.maintenance.kind.invalid" })
      .default("breakdown"),
    status: z
      .enum(MAINTENANCE_STATUSES, { error: "validation.maintenance.status.invalid" })
      .default("open"),
    reportedOn: date("validation.job.date.invalid"),
    fixedOn: z
      .string()
      .transform(blank)
      .pipe(date("validation.job.date.invalid").optional())
      .optional(),
    description: z
      .string({ error: "validation.maintenance.description.required" })
      .transform(clean)
      .pipe(
        z
          .string()
          .min(2, { error: "validation.maintenance.description.required" })
          .max(500, { error: "validation.maintenance.description.tooLong" }),
      ),
    cost: money(100_000_000, "validation.maintenance.cost.invalid", false).optional(),
    vendor: optionalText(80, "validation.maintenance.vendor.tooLong"),
    clientCreatedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.fixedOn && v.fixedOn < v.reportedOn) {
      ctx.addIssue({
        code: "custom",
        path: ["fixedOn"],
        message: "validation.maintenance.fixedOn.beforeReported",
      });
    }
  });
export type MaintenanceFormValues = z.input<typeof maintenanceSchema>;
export type MaintenanceInput = z.output<typeof maintenanceSchema>;

// -----------------------------------------------------------------------------
// Expenses
// -----------------------------------------------------------------------------
export const expenseSchema = z.object({
  id: optionalUuid("errors.invalidInput"),
  categoryId: z
    .string({ error: "validation.expense.category.required" })
    .regex(UUID, { error: "validation.expense.category.required" }),
  machineId: optionalUuid("validation.job.machine.required"),
  spentOn: date("validation.job.date.invalid"),
  amount: money(1_000_000_000, "validation.expense.amount.invalid", true),
  paidTo: optionalText(80, "validation.expense.paidTo.tooLong"),
  paymentMode: z
    .string()
    .transform(blank)
    .pipe(z.enum(PAYMENT_MODES, { error: "validation.expense.mode.invalid" }).optional())
    .optional(),
  notes: optionalNotes,
});
export type ExpenseFormValues = z.input<typeof expenseSchema>;
export type ExpenseInput = z.output<typeof expenseSchema>;

export const COST_VALIDATION_KEYS = [
  "validation.fuel.litres.invalid",
  "validation.fuel.amount.invalid",
  "validation.fuel.meter.invalid",
  "validation.fuel.station.tooLong",
  "validation.maintenance.kind.invalid",
  "validation.maintenance.status.invalid",
  "validation.maintenance.description.required",
  "validation.maintenance.description.tooLong",
  "validation.maintenance.cost.invalid",
  "validation.maintenance.vendor.tooLong",
  "validation.maintenance.fixedOn.beforeReported",
  "validation.expense.category.required",
  "validation.expense.amount.invalid",
  "validation.expense.paidTo.tooLong",
  "validation.expense.mode.invalid",
] as const;
