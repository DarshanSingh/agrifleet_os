import { RECEIPT_MODES, rupeesToPaise } from "@agrifleet/domain";
import { z } from "zod";
import { optionalNotes } from "./customer";

const blank = (v: string) => (v === "" ? undefined : v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const optionalUuid = (error: string) =>
  z.string().transform(blank).pipe(z.string().regex(UUID, { error }).optional()).optional();

/** Money received from a customer (optionally for one job). Mirrors migration 0010. */
export const paymentSchema = z
  .object({
    id: optionalUuid("errors.invalidInput"),
    customerId: optionalUuid("validation.job.customer.invalid"),
    jobId: optionalUuid("errors.invalidInput"),
    receivedOn: z
      .string({ error: "validation.job.date.invalid" })
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "validation.job.date.invalid" }),
    amount: z
      .string()
      .trim()
      .transform((v, ctx) => {
        const p = rupeesToPaise(v);
        if (p === null || p === 0 || p > 1_000_000_000) {
          ctx.addIssue({ code: "custom", message: "validation.payment.amount.invalid" });
          return z.NEVER;
        }
        return p;
      }),
    mode: z
      .string()
      .transform(blank)
      .pipe(z.enum(RECEIPT_MODES, { error: "validation.expense.mode.invalid" }).optional())
      .optional(),
    reference: z
      .string()
      .trim()
      .transform(blank)
      .pipe(z.string().max(60, { error: "validation.payment.reference.tooLong" }).optional())
      .optional(),
    notes: optionalNotes,
  })
  .superRefine((v, ctx) => {
    if (!v.customerId && !v.jobId) {
      ctx.addIssue({
        code: "custom",
        path: ["customerId"],
        message: "validation.payment.customer.required",
      });
    }
  });

export type PaymentFormValues = z.input<typeof paymentSchema>;
export type PaymentInput = z.output<typeof paymentSchema>;

export const PAYMENT_VALIDATION_KEYS = [
  "validation.payment.amount.invalid",
  "validation.payment.reference.tooLong",
  "validation.payment.customer.required",
  "validation.payment.customer.mismatch",
] as const;
