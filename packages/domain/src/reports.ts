/**
 * Report maths: pure functions over rows already loaded (and already limited
 * by RLS to what the viewer may see). Money in paise, quantities per unit id.
 */

export const RECEIPT_MODES = ["cash", "upi", "bank"] as const;
export type ReceiptMode = (typeof RECEIPT_MODES)[number];
export const isReceiptMode = (v: unknown): v is ReceiptMode =>
  typeof v === "string" && (RECEIPT_MODES as readonly string[]).includes(v);

interface DoneJob {
  readonly machineId: string;
  readonly operatorId: string | null;
  readonly unitId: string;
  readonly quantity: number | null;
  readonly amountPaise: number | null;
}
interface Fill {
  readonly machineId: string;
  readonly operatorId: string | null;
  readonly litres: number;
  readonly amountPaise: number | null;
}
interface Repair {
  readonly machineId: string;
  readonly costPaise: number | null;
}
interface Spend {
  readonly machineId: string | null;
  readonly amountPaise: number;
}

export interface MachineReportRow {
  readonly machineId: string;
  readonly jobsDone: number;
  /** unitId -> total quantity */
  readonly quantity: Readonly<Record<string, number>>;
  readonly workPaise: number;
  readonly litres: number;
  readonly dieselPaise: number;
  readonly repairsPaise: number;
  readonly expensesPaise: number;
  readonly profitPaise: number;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function machineReport(
  machineIds: readonly string[],
  data: {
    jobs: readonly DoneJob[];
    fuel: readonly Fill[];
    repairs: readonly Repair[];
    expenses: readonly Spend[];
  },
): MachineReportRow[] {
  return machineIds.map((id) => {
    const jobs = data.jobs.filter((j) => j.machineId === id);
    const fuel = data.fuel.filter((f) => f.machineId === id);
    const quantity: Record<string, number> = {};
    for (const j of jobs)
      if (j.quantity !== null) quantity[j.unitId] = round3((quantity[j.unitId] ?? 0) + j.quantity);
    const workPaise = jobs.reduce((a, j) => a + (j.amountPaise ?? 0), 0);
    const dieselPaise = fuel.reduce((a, f) => a + (f.amountPaise ?? 0), 0);
    const repairsPaise = data.repairs
      .filter((r) => r.machineId === id)
      .reduce((a, r) => a + (r.costPaise ?? 0), 0);
    const expensesPaise = data.expenses
      .filter((e) => e.machineId === id)
      .reduce((a, e) => a + e.amountPaise, 0);
    return {
      machineId: id,
      jobsDone: jobs.length,
      quantity,
      workPaise,
      litres: round2(fuel.reduce((a, f) => a + f.litres, 0)),
      dieselPaise,
      repairsPaise,
      expensesPaise,
      profitPaise: workPaise - dieselPaise - repairsPaise - expensesPaise,
    };
  });
}

export interface OperatorReportRow {
  readonly operatorId: string | null;
  readonly jobsDone: number;
  readonly quantity: Readonly<Record<string, number>>;
  readonly workPaise: number;
  readonly litres: number;
}

/** One row per operator who did work or filled diesel; unassigned work is operatorId null. */
export function operatorReport(data: {
  jobs: readonly DoneJob[];
  fuel: readonly Fill[];
}): OperatorReportRow[] {
  const ids = new Set<string | null>([
    ...data.jobs.map((j) => j.operatorId),
    ...data.fuel.map((f) => f.operatorId),
  ]);
  return [...ids].map((id) => {
    const jobs = data.jobs.filter((j) => j.operatorId === id);
    const quantity: Record<string, number> = {};
    for (const j of jobs)
      if (j.quantity !== null) quantity[j.unitId] = round3((quantity[j.unitId] ?? 0) + j.quantity);
    return {
      operatorId: id,
      jobsDone: jobs.length,
      quantity,
      workPaise: jobs.reduce((a, j) => a + (j.amountPaise ?? 0), 0),
      litres: round2(
        data.fuel.filter((f) => f.operatorId === id).reduce((a, f) => a + f.litres, 0),
      ),
    };
  });
}

/**
 * CSV for Excel/Sheets: CRLF lines, quoted cells, UTF-8 BOM so Hindi shows
 * correctly in Excel, and cells that look like formulas are prefixed with '
 * so a farmer's name like "=HYPERLINK(...)" can't run as a formula.
 */
const BOM = String.fromCharCode(0xfeff);

export function toCsv(rows: readonly (readonly (string | number | null)[])[]): string {
  const cell = (v: string | number | null) => {
    if (v === null) return "";
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n']/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `${BOM}${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

/** Paise as a plain rupee number for CSV ("1200.50"), no symbol or grouping. */
export const paiseToRupeesCsv = (paise: number | null) =>
  paise === null
    ? null
    : `${paise < 0 ? "-" : ""}${Math.floor(Math.abs(paise) / 100)}.${String(Math.abs(paise) % 100).padStart(2, "0")}`;

/**
 * WhatsApp "click to chat" link with a prefilled message. Nothing is sent
 * automatically: the person reviews and sends it from their own WhatsApp.
 */
export function whatsAppUrl(e164Phone: string | null, text: string): string {
  const digits = e164Phone ? e164Phone.replace(/\D/g, "") : "";
  const q = `text=${encodeURIComponent(text)}`;
  return digits ? `https://wa.me/${digits}?${q}` : `https://wa.me/?${q}`;
}
