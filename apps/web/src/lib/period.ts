import { todayIST } from "@agrifleet/domain";

export const PERIODS = ["thisMonth", "lastMonth", "all"] as const;
export type Period = (typeof PERIODS)[number];

export const isPeriod = (v: unknown): v is Period =>
  typeof v === "string" && (PERIODS as readonly string[]).includes(v);

/** Date range (IST, YYYY-MM-DD) for a period. "all" has no bounds. */
export function periodRange(p: Period, now: Date = new Date()): { from?: string; to?: string } {
  if (p === "all") return {};
  const [y, m] = todayIST(now).split("-").map(Number) as [number, number];
  const year = p === "thisMonth" ? y : m === 1 ? y - 1 : y;
  const month = p === "thisMonth" ? m : m === 1 ? 12 : m - 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${String(last).padStart(2, "0")}` };
}
