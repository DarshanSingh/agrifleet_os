import {
  isMaintenanceKind,
  isMaintenanceStatus,
  isPaymentMode,
  type MaintenanceKind,
  type MaintenanceStatus,
  type PaymentMode,
} from "@agrifleet/domain";
import {
  catalogNameSchema,
  expenseSchema,
  fuelSchema,
  maintenanceSchema,
  type ExpenseFormValues,
  type FuelFormValues,
  type MaintenanceFormValues,
} from "@agrifleet/validation";
import type { AgriFleetClient } from "./client";
import { DbError } from "./errors";
import type { CatalogItem } from "./machines";
import { failWrite, parseOrThrow } from "./shared";

const num = (v: number | string | null) => (v === null ? null : Number(v));

interface Range {
  from?: string;
  to?: string;
  machineId?: string;
  includeVoided?: boolean;
  limit?: number;
}

type VoidTable = "fuel_logs" | "maintenance_records" | "expenses";

async function voidRow(
  client: AgriFleetClient,
  table: VoidTable,
  organizationId: string,
  id: string,
) {
  const { data, error } = await client
    .from(table)
    .update({ voided_at: new Date().toISOString() })
    .eq("organization_id", organizationId)
    .eq("id", id)
    .is("voided_at", null)
    .select("id")
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
}

// -----------------------------------------------------------------------------
// Diesel
// -----------------------------------------------------------------------------
export interface FuelLog {
  readonly id: string;
  readonly machineId: string;
  readonly operatorId: string | null;
  readonly filledOn: string;
  readonly litres: number;
  readonly amountPaise: number | null;
  readonly meterReading: number | null;
  readonly station: string | null;
  readonly notes: string | null;
  readonly clientCreatedAt: string | null;
  readonly voidedAt: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string;
}

const FUEL =
  "id, machine_id, operator_id, filled_on, litres, amount_paise, meter_reading, station, notes, client_created_at, voided_at, created_by, created_at";

interface FuelRow {
  id: string;
  machine_id: string;
  operator_id: string | null;
  filled_on: string;
  litres: number;
  amount_paise: number | null;
  meter_reading: number | null;
  station: string | null;
  notes: string | null;
  client_created_at: string | null;
  voided_at: string | null;
  created_by: string | null;
  created_at: string;
}

const toFuel = (r: FuelRow): FuelLog => ({
  id: r.id,
  machineId: r.machine_id,
  operatorId: r.operator_id,
  filledOn: r.filled_on,
  litres: Number(r.litres),
  amountPaise: num(r.amount_paise),
  meterReading: num(r.meter_reading),
  station: r.station,
  notes: r.notes,
  clientCreatedAt: r.client_created_at,
  voidedAt: r.voided_at,
  createdBy: r.created_by,
  createdAt: r.created_at,
});

export async function listFuel(
  client: AgriFleetClient,
  organizationId: string,
  f: Range & { operatorId?: string } = {},
): Promise<readonly FuelLog[]> {
  let q = client.from("fuel_logs").select(FUEL).eq("organization_id", organizationId);
  if (!f.includeVoided) q = q.is("voided_at", null);
  if (f.from) q = q.gte("filled_on", f.from);
  if (f.to) q = q.lte("filled_on", f.to);
  if (f.machineId) q = q.eq("machine_id", f.machineId);
  if (f.operatorId) q = q.eq("operator_id", f.operatorId);
  const { data, error } = await q
    .order("filled_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(f.limit ?? 500);
  if (error) failWrite(error);
  return (data ?? []).map(toFuel);
}

async function getFuel(client: AgriFleetClient, organizationId: string, id: string) {
  const { data, error } = await client
    .from("fuel_logs")
    .select(FUEL)
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (error) failWrite(error);
  return data ? toFuel(data) : null;
}

export async function createFuel(
  client: AgriFleetClient,
  organizationId: string,
  values: FuelFormValues,
): Promise<FuelLog> {
  const v = parseOrThrow(fuelSchema, values);
  const { data, error } = await client
    .from("fuel_logs")
    .insert({
      organization_id: organizationId,
      ...(v.id ? { id: v.id } : {}),
      ...(v.clientCreatedAt ? { client_created_at: v.clientCreatedAt } : {}),
      machine_id: v.machineId,
      operator_id: v.operatorId ?? null,
      filled_on: v.filledOn,
      litres: v.litres ?? 0,
      amount_paise: v.amount ?? null,
      meter_reading: v.meterReading ?? null,
      station: v.station ?? null,
      notes: v.notes ?? null,
    })
    .select(FUEL)
    .single();
  if (error) {
    // Offline re-send of an entry that already arrived.
    if (error.code === "23505" && v.id) {
      const existing = await getFuel(client, organizationId, v.id);
      if (existing) return existing;
    }
    failWrite(error);
  }
  if (!data) throw new DbError("unknown");
  return toFuel(data);
}

export const voidFuel = (client: AgriFleetClient, organizationId: string, id: string) =>
  voidRow(client, "fuel_logs", organizationId, id);

// -----------------------------------------------------------------------------
// Maintenance
// -----------------------------------------------------------------------------
export interface MaintenanceRecord {
  readonly id: string;
  readonly machineId: string;
  readonly kind: MaintenanceKind;
  readonly status: MaintenanceStatus;
  readonly reportedOn: string;
  readonly fixedOn: string | null;
  readonly description: string;
  readonly costPaise: number | null;
  readonly vendor: string | null;
  readonly clientCreatedAt: string | null;
  readonly voidedAt: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string;
}

const MAINT =
  "id, machine_id, kind, status, reported_on, fixed_on, description, cost_paise, vendor, client_created_at, voided_at, created_by, created_at";

interface MaintRow {
  id: string;
  machine_id: string;
  kind: string;
  status: string;
  reported_on: string;
  fixed_on: string | null;
  description: string;
  cost_paise: number | null;
  vendor: string | null;
  client_created_at: string | null;
  voided_at: string | null;
  created_by: string | null;
  created_at: string;
}

const toMaint = (r: MaintRow): MaintenanceRecord => ({
  id: r.id,
  machineId: r.machine_id,
  kind: isMaintenanceKind(r.kind) ? r.kind : "repair",
  status: isMaintenanceStatus(r.status) ? r.status : "open",
  reportedOn: r.reported_on,
  fixedOn: r.fixed_on,
  description: r.description,
  costPaise: num(r.cost_paise),
  vendor: r.vendor,
  clientCreatedAt: r.client_created_at,
  voidedAt: r.voided_at,
  createdBy: r.created_by,
  createdAt: r.created_at,
});

export async function listMaintenance(
  client: AgriFleetClient,
  organizationId: string,
  f: Range & { status?: MaintenanceStatus } = {},
): Promise<readonly MaintenanceRecord[]> {
  let q = client.from("maintenance_records").select(MAINT).eq("organization_id", organizationId);
  if (!f.includeVoided) q = q.is("voided_at", null);
  if (f.status) q = q.eq("status", f.status);
  if (f.from) q = q.gte("reported_on", f.from);
  if (f.to) q = q.lte("reported_on", f.to);
  if (f.machineId) q = q.eq("machine_id", f.machineId);
  const { data, error } = await q
    .order("reported_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(f.limit ?? 500);
  if (error) failWrite(error);
  return (data ?? []).map(toMaint);
}

export async function getMaintenance(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
): Promise<MaintenanceRecord | null> {
  const { data, error } = await client
    .from("maintenance_records")
    .select(MAINT)
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (error) failWrite(error);
  return data ? toMaint(data) : null;
}

const maintColumns = (v: ReturnType<typeof parseMaint>) => ({
  machine_id: v.machineId,
  kind: v.kind,
  status: v.status,
  reported_on: v.reportedOn,
  fixed_on: v.fixedOn ?? null,
  description: v.description,
  cost_paise: v.cost ?? null,
  vendor: v.vendor ?? null,
});
const parseMaint = (values: MaintenanceFormValues) => parseOrThrow(maintenanceSchema, values);

export async function createMaintenance(
  client: AgriFleetClient,
  organizationId: string,
  values: MaintenanceFormValues,
): Promise<MaintenanceRecord> {
  const v = parseMaint(values);
  const { data, error } = await client
    .from("maintenance_records")
    .insert({
      organization_id: organizationId,
      ...(v.id ? { id: v.id } : {}),
      ...(v.clientCreatedAt ? { client_created_at: v.clientCreatedAt } : {}),
      ...maintColumns(v),
    })
    .select(MAINT)
    .single();
  if (error) {
    if (error.code === "23505" && v.id) {
      const existing = await getMaintenance(client, organizationId, v.id);
      if (existing) return existing;
    }
    failWrite(error);
  }
  if (!data) throw new DbError("unknown");
  return toMaint(data);
}

export async function updateMaintenance(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
  values: MaintenanceFormValues,
): Promise<MaintenanceRecord> {
  const v = parseMaint(values);
  const { data, error } = await client
    .from("maintenance_records")
    .update(maintColumns(v))
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select(MAINT)
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
  return toMaint(data);
}

export const voidMaintenance = (client: AgriFleetClient, organizationId: string, id: string) =>
  voidRow(client, "maintenance_records", organizationId, id);

// -----------------------------------------------------------------------------
// Expenses
// -----------------------------------------------------------------------------
export interface Expense {
  readonly id: string;
  readonly categoryId: string;
  readonly machineId: string | null;
  readonly spentOn: string;
  readonly amountPaise: number;
  readonly paidTo: string | null;
  readonly paymentMode: PaymentMode | null;
  readonly notes: string | null;
  readonly voidedAt: string | null;
  readonly createdAt: string;
}

const EXP =
  "id, category_id, machine_id, spent_on, amount_paise, paid_to, payment_mode, notes, voided_at, created_at";

interface ExpRow {
  id: string;
  category_id: string;
  machine_id: string | null;
  spent_on: string;
  amount_paise: number;
  paid_to: string | null;
  payment_mode: string | null;
  notes: string | null;
  voided_at: string | null;
  created_at: string;
}

const toExpense = (r: ExpRow): Expense => ({
  id: r.id,
  categoryId: r.category_id,
  machineId: r.machine_id,
  spentOn: r.spent_on,
  amountPaise: Number(r.amount_paise),
  paidTo: r.paid_to,
  paymentMode: isPaymentMode(r.payment_mode) ? r.payment_mode : null,
  notes: r.notes,
  voidedAt: r.voided_at,
  createdAt: r.created_at,
});

export async function listExpenseCategories(
  client: AgriFleetClient,
  organizationId: string,
): Promise<readonly CatalogItem[]> {
  const { data, error } = await client
    .from("expense_categories")
    .select("id, code, name, active")
    .eq("organization_id", organizationId);
  if (error) failWrite(error);
  return [...(data ?? [])].sort(
    (a, b) =>
      Number(a.code === null) - Number(b.code === null) ||
      (a.code ?? a.name ?? "").localeCompare(b.code ?? b.name ?? ""),
  );
}

export async function addExpenseCategory(
  client: AgriFleetClient,
  organizationId: string,
  rawName: string,
): Promise<CatalogItem> {
  const name = parseOrThrow(catalogNameSchema, rawName);
  const { data, error } = await client
    .from("expense_categories")
    .insert({ organization_id: organizationId, name })
    .select("id, code, name, active")
    .single();
  if (error) failWrite(error);
  if (!data) throw new DbError("unknown");
  return data;
}

export async function setExpenseCategoryActive(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
  active: boolean,
): Promise<void> {
  const { data, error } = await client
    .from("expense_categories")
    .update({ active })
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
}

export async function listExpenses(
  client: AgriFleetClient,
  organizationId: string,
  f: Range & { categoryId?: string } = {},
): Promise<readonly Expense[]> {
  let q = client.from("expenses").select(EXP).eq("organization_id", organizationId);
  if (!f.includeVoided) q = q.is("voided_at", null);
  if (f.from) q = q.gte("spent_on", f.from);
  if (f.to) q = q.lte("spent_on", f.to);
  if (f.machineId) q = q.eq("machine_id", f.machineId);
  if (f.categoryId) q = q.eq("category_id", f.categoryId);
  const { data, error } = await q
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(f.limit ?? 500);
  if (error) failWrite(error);
  return (data ?? []).map(toExpense);
}

export async function createExpense(
  client: AgriFleetClient,
  organizationId: string,
  values: ExpenseFormValues,
): Promise<Expense> {
  const v = parseOrThrow(expenseSchema, values);
  const { data, error } = await client
    .from("expenses")
    .insert({
      organization_id: organizationId,
      ...(v.id ? { id: v.id } : {}),
      category_id: v.categoryId,
      machine_id: v.machineId ?? null,
      spent_on: v.spentOn,
      amount_paise: v.amount ?? 0,
      paid_to: v.paidTo ?? null,
      payment_mode: v.paymentMode ?? null,
      notes: v.notes ?? null,
    })
    .select(EXP)
    .single();
  if (error) failWrite(error);
  if (!data) throw new DbError("unknown");
  return toExpense(data);
}

export const voidExpense = (client: AgriFleetClient, organizationId: string, id: string) =>
  voidRow(client, "expenses", organizationId, id);
