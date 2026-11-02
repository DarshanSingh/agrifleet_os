import { isReceiptMode, type ReceiptMode } from "@agrifleet/domain";
import { paymentSchema, type PaymentFormValues } from "@agrifleet/validation";
import type { AgriFleetClient } from "./client";
import { DbError, toDbError } from "./errors";
import { failWrite, parseOrThrow } from "./shared";

export interface Payment {
  readonly id: string;
  readonly customerId: string | null;
  readonly jobId: string | null;
  readonly receivedOn: string;
  readonly amountPaise: number;
  readonly mode: ReceiptMode | null;
  readonly reference: string | null;
  readonly notes: string | null;
  readonly voidedAt: string | null;
  readonly createdAt: string;
}

const COLS =
  "id, customer_id, job_id, received_on, amount_paise, mode, reference, notes, voided_at, created_at";

interface Row {
  id: string;
  customer_id: string | null;
  job_id: string | null;
  received_on: string;
  amount_paise: number;
  mode: string | null;
  reference: string | null;
  notes: string | null;
  voided_at: string | null;
  created_at: string;
}

const toPayment = (r: Row): Payment => ({
  id: r.id,
  customerId: r.customer_id,
  jobId: r.job_id,
  receivedOn: r.received_on,
  amountPaise: Number(r.amount_paise),
  mode: isReceiptMode(r.mode) ? r.mode : null,
  reference: r.reference,
  notes: r.notes,
  voidedAt: r.voided_at,
  createdAt: r.created_at,
});

export async function listPayments(
  client: AgriFleetClient,
  organizationId: string,
  f: {
    from?: string;
    to?: string;
    customerId?: string;
    jobId?: string;
    includeVoided?: boolean;
    limit?: number;
  } = {},
): Promise<readonly Payment[]> {
  let q = client.from("payments").select(COLS).eq("organization_id", organizationId);
  if (!f.includeVoided) q = q.is("voided_at", null);
  if (f.from) q = q.gte("received_on", f.from);
  if (f.to) q = q.lte("received_on", f.to);
  if (f.customerId) q = q.eq("customer_id", f.customerId);
  if (f.jobId) q = q.eq("job_id", f.jobId);
  const { data, error } = await q
    .order("received_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(f.limit ?? 500);
  if (error) failWrite(error);
  return (data ?? []).map(toPayment);
}

export async function createPayment(
  client: AgriFleetClient,
  organizationId: string,
  values: PaymentFormValues,
): Promise<Payment> {
  const v = parseOrThrow(paymentSchema, values);
  const { data, error } = await client
    .from("payments")
    .insert({
      organization_id: organizationId,
      ...(v.id ? { id: v.id } : {}),
      customer_id: v.customerId ?? null,
      job_id: v.jobId ?? null,
      received_on: v.receivedOn,
      amount_paise: v.amount,
      mode: v.mode ?? null,
      reference: v.reference ?? null,
      notes: v.notes ?? null,
    })
    .select(COLS)
    .single();
  if (error) {
    // 22023: the chosen customer isn't the job's customer.
    if (error.code === "22023") {
      throw new DbError("invalid_input", {
        sourceCode: "22023",
        fieldErrors: { customerId: "validation.payment.customer.mismatch" },
      });
    }
    failWrite(error);
  }
  if (!data) throw new DbError("unknown");
  return toPayment(data);
}

export async function voidPayment(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
): Promise<void> {
  const { data, error } = await client
    .from("payments")
    .update({ voided_at: new Date().toISOString() })
    .eq("organization_id", organizationId)
    .eq("id", id)
    .is("voided_at", null)
    .select("id")
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
}

export interface Receivable {
  /** null for a done job typed without a customer (then jobId is set). */
  readonly customerId: string | null;
  readonly jobId: string | null;
  readonly billedPaise: number;
  readonly paidPaise: number;
  /** Positive = they owe you; negative = paid in advance. */
  readonly balancePaise: number;
  readonly lastWorkOn: string | null;
  readonly lastPaidOn: string | null;
}

/** Dues per customer (finance roles only; others get an empty list). */
export async function listReceivables(
  client: AgriFleetClient,
  organizationId: string,
): Promise<readonly Receivable[]> {
  const { data, error } = await client.rpc("receivables", { p_organization_id: organizationId });
  if (error) throw toDbError(error);
  return (data ?? [])
    .map((r) => ({
      customerId: (r.customer_id as string | null) ?? null,
      jobId: (r.job_id as string | null) ?? null,
      billedPaise: Number(r.billed_paise),
      paidPaise: Number(r.paid_paise),
      balancePaise: Number(r.balance_paise),
      lastWorkOn: (r.last_work_on as string | null) ?? null,
      lastPaidOn: (r.last_paid_on as string | null) ?? null,
    }))
    .sort((a, b) => b.balancePaise - a.balancePaise);
}
