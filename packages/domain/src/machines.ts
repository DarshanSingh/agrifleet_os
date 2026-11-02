/**
 * Machine catalog codes. Must match the CHECK constraints in migration 0006.
 * Built-in rows carry a code (translated in the UI); custom rows carry a name.
 */
export const MACHINE_CATEGORY_CODES = [
  "baler",
  "rake",
  "tractor",
  "combine",
  "rotavator",
  "jcb",
  "other",
] as const;
export type MachineCategoryCode = (typeof MACHINE_CATEGORY_CODES)[number];

export const BILLING_UNIT_CODES = ["acre", "hour", "bale", "trip", "day", "tonne"] as const;
export type BillingUnitCode = (typeof BILLING_UNIT_CODES)[number];

export const MACHINE_STATUSES = ["active", "in_repair", "retired"] as const;
export type MachineStatus = (typeof MACHINE_STATUSES)[number];

export const isCategoryCode = (v: unknown): v is MachineCategoryCode =>
  typeof v === "string" && (MACHINE_CATEGORY_CODES as readonly string[]).includes(v);
export const isUnitCode = (v: unknown): v is BillingUnitCode =>
  typeof v === "string" && (BILLING_UNIT_CODES as readonly string[]).includes(v);
export const isMachineStatus = (v: unknown): v is MachineStatus =>
  typeof v === "string" && (MACHINE_STATUSES as readonly string[]).includes(v);

/** i18n key for a built-in category, or null for a custom one (show its name). */
export const categoryLabelKey = (code: string | null) =>
  isCategoryCode(code) ? `machines.category.${code}` : null;
export const unitLabelKey = (code: string | null) =>
  isUnitCode(code) ? `machines.unit.${code}` : null;
export const statusLabelKey = (s: MachineStatus) => `machines.status.${s}`;

/**
 * Normalise a vehicle registration as typed ("hr-56 a 1234") to the stored form
 * ("HR56A1234"). Returns "" for blank input. Does not judge validity beyond shape.
 */
export function normaliseRegistration(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Parse a rupee amount typed by a person ("1,250.50", "₹ 45", "45.5") into
 * integer paise. Returns null when it is not a plain non-negative amount with
 * at most two decimals. Never uses floating point for the result.
 */
export function rupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!m) return null;
  const rupees = Number(m[1]);
  const fraction = Number((m[2] ?? "").padEnd(2, "0") || "0");
  return rupees * 100 + fraction;
}

/** Inverse of rupeesToPaise for prefilling inputs: 4500 -> "45", 125050 -> "1250.50". */
export function paiseToRupeesInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  const r = Math.floor(paise / 100);
  const p = paise % 100;
  return p === 0 ? String(r) : `${r}.${String(p).padStart(2, "0")}`;
}
