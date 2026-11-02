/** Diesel, maintenance and expenses. Codes must match migration 0008. */

export const EXPENSE_CATEGORY_CODES = [
  "labour",
  "spare_parts",
  "tyres",
  "insurance",
  "permit_tax",
  "transport",
  "food",
  "rent",
  "loan_emi",
  "other",
] as const;
export type ExpenseCategoryCode = (typeof EXPENSE_CATEGORY_CODES)[number];
export const expenseCategoryLabelKey = (code: string) =>
  (EXPENSE_CATEGORY_CODES as readonly string[]).includes(code) ? `expenses.category.${code}` : null;

export const PAYMENT_MODES = ["cash", "upi", "bank", "credit"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];
export const isPaymentMode = (v: unknown): v is PaymentMode =>
  typeof v === "string" && (PAYMENT_MODES as readonly string[]).includes(v);
export const paymentModeLabelKey = (m: PaymentMode) => `expenses.mode.${m}` as const;

export const MAINTENANCE_KINDS = ["breakdown", "service", "repair"] as const;
export type MaintenanceKind = (typeof MAINTENANCE_KINDS)[number];
export const isMaintenanceKind = (v: unknown): v is MaintenanceKind =>
  typeof v === "string" && (MAINTENANCE_KINDS as readonly string[]).includes(v);
export const maintenanceKindLabelKey = (k: MaintenanceKind) => `maintenance.kind.${k}` as const;

export const MAINTENANCE_STATUSES = ["open", "fixed"] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];
export const isMaintenanceStatus = (v: unknown): v is MaintenanceStatus =>
  typeof v === "string" && (MAINTENANCE_STATUSES as readonly string[]).includes(v);
export const maintenanceStatusLabelKey = (s: MaintenanceStatus) =>
  `maintenance.status.${s}` as const;

/**
 * Decimal text -> number with at most `decimals` places and at most `max`.
 * Accepts "1,200.5" and spaces. null for anything else (including ≤ 0 when `positive`).
 */
export function parseDecimal(
  input: string,
  { decimals, max, positive = false }: { decimals: number; max: number; positive?: boolean },
): number | null {
  const s = input.replace(/[\s,]/g, "");
  const m = new RegExp(`^(\\d{1,9})(?:\\.(\\d{1,${decimals}}))?$`).exec(s);
  if (!m) return null;
  const scale = 10 ** decimals;
  const scaled = Number(m[1]) * scale + Number((m[2] ?? "").padEnd(decimals, "0"));
  const value = scaled / scale;
  if (value > max || (positive && scaled === 0)) return null;
  return value;
}

/** ₹ per litre (paise), rounded; null if not computable. */
export function pricePerLitrePaise(amountPaise: number | null, litres: number): number | null {
  if (amountPaise === null || litres <= 0) return null;
  return Math.round(amountPaise / litres);
}

export interface CostInputs {
  /** Amounts of done jobs, paise. */
  readonly work: readonly number[];
  readonly diesel: readonly (number | null)[];
  readonly repairs: readonly (number | null)[];
  readonly expenses: readonly number[];
}

export interface CostSummary {
  readonly workPaise: number;
  readonly dieselPaise: number;
  readonly repairsPaise: number;
  readonly expensesPaise: number;
  /** work − diesel − repairs − expenses (can be negative). */
  readonly profitPaise: number;
}

const sum = (xs: readonly (number | null)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);

export function costSummary(i: CostInputs): CostSummary {
  const workPaise = sum(i.work);
  const dieselPaise = sum(i.diesel);
  const repairsPaise = sum(i.repairs);
  const expensesPaise = sum(i.expenses);
  return {
    workPaise,
    dieselPaise,
    repairsPaise,
    expensesPaise,
    profitPaise: workPaise - dieselPaise - repairsPaise - expensesPaise,
  };
}
