import { TIME_ZONE } from "./format";

export const JOB_STATUSES = ["booked", "in_progress", "done", "cancelled"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const isJobStatus = (v: unknown): v is JobStatus =>
  typeof v === "string" && (JOB_STATUSES as readonly string[]).includes(v);

export const jobStatusLabelKey = (s: JobStatus) => `jobs.status.${s}` as const;

/** Largest quantity the database accepts (numeric(12,3), checked ≤ 1,000,000). */
export const MAX_QUANTITY = 1_000_000;

/**
 * Status moves a person may make from the job screen. Managers can move a job
 * anywhere (including reopening); operators can only move their own open job
 * forward. The database enforces the same rule (migration 0007).
 */
export function nextJobStatuses(current: JobStatus, isManager: boolean): readonly JobStatus[] {
  if (isManager) return JOB_STATUSES.filter((s) => s !== current);
  switch (current) {
    case "booked":
      return ["in_progress", "done"];
    case "in_progress":
      return ["done"];
    default:
      return [];
  }
}

/**
 * "2.5", "1,200", "0.125" -> thousandths as an integer (2500, 1200000, 125).
 * At most 3 decimals; null for anything else. Integer maths avoids float drift.
 */
export function parseQuantityThousandths(input: string): number | null {
  const s = input.replace(/[\s,]/g, "");
  const m = /^(\d{1,7})(?:\.(\d{1,3}))?$/.exec(s);
  if (!m) return null;
  const whole = Number(m[1]);
  const frac = Number((m[2] ?? "").padEnd(3, "0"));
  const v = whole * 1000 + frac;
  return v <= MAX_QUANTITY * 1000 ? v : null;
}

/** Same rounding as the database: round(quantity × rate) to whole paise (half away from zero). */
export function jobAmountPaise(quantityThousandths: number, ratePaise: number): number {
  const product = BigInt(quantityThousandths) * BigInt(ratePaise);
  return Number((product + 500n) / 1000n);
}

/** 2500 -> "2.5", 120000 -> "120" (for showing and editing quantities). */
export function formatQuantity(quantity: number): string {
  return String(Math.round(quantity * 1000) / 1000);
}

/**
 * Indian mobile number to E.164 (+91XXXXXXXXXX), or null.
 * Accepts spaces, dashes, a leading 0, 91 or +91.
 */
export function normaliseIndianPhone(input: string): string | null {
  let d = input.replace(/[^\d+]/g, "");
  if (d.startsWith("+91")) d = d.slice(3);
  else if (d.startsWith("0091")) d = d.slice(4);
  else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

/** "+919812345678" -> "98123 45678" for display. */
export function formatIndianPhone(e164: string): string {
  const d = e164.replace(/^\+91/, "");
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : e164;
}

/** Today's date in India as YYYY-MM-DD (what a job's work_date defaults to). */
export function todayIST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** First day of the current month in India, YYYY-MM-DD. */
export function monthStartIST(now: Date = new Date()): string {
  return `${todayIST(now).slice(0, 8)}01`;
}
