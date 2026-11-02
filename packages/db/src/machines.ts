import { isMachineStatus, type MachineStatus } from "@agrifleet/domain";
import {
  catalogNameSchema,
  machineSchema,
  type MachineFormValues,
  type MachineInput,
} from "@agrifleet/validation";
import type { AgriFleetClient } from "./client";
import { DbError, toDbError, type SupabaseLikeError } from "./errors";

export interface CatalogItem {
  readonly id: string;
  /** Built-in code (translated by the UI) or null for a custom item. */
  readonly code: string | null;
  /** Custom name; null for built-in items. */
  readonly name: string | null;
  readonly active: boolean;
}

export interface Catalog {
  readonly categories: readonly CatalogItem[];
  readonly units: readonly CatalogItem[];
}

export interface Machine {
  readonly id: string;
  readonly name: string;
  readonly categoryId: string;
  readonly registrationNo: string | null;
  readonly makeModel: string | null;
  readonly yearOfPurchase: number | null;
  readonly status: MachineStatus;
  readonly defaultUnitId: string | null;
  readonly defaultRatePaise: number | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

const MACHINE_COLUMNS =
  "id, name, category_id, registration_no, make_model, year_of_purchase, status, default_unit_id, default_rate_paise, notes, created_at, updated_at";

interface MachineRow {
  id: string;
  name: string;
  category_id: string;
  registration_no: string | null;
  make_model: string | null;
  year_of_purchase: number | null;
  status: string;
  default_unit_id: string | null;
  default_rate_paise: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const toMachine = (r: MachineRow): Machine => ({
  id: r.id,
  name: r.name,
  categoryId: r.category_id,
  registrationNo: r.registration_no,
  makeModel: r.make_model,
  yearOfPurchase: r.year_of_purchase,
  status: isMachineStatus(r.status) ? r.status : "active",
  defaultUnitId: r.default_unit_id,
  defaultRatePaise: r.default_rate_paise === null ? null : Number(r.default_rate_paise),
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Unique-name and unique-registration clashes become "duplicate". */
const fail = (error: SupabaseLikeError): never => {
  if (error.code === "23505") throw new DbError("duplicate", { sourceCode: "23505" });
  if (error.code === "23503") throw new DbError("invalid_input", { sourceCode: "23503" });
  throw toDbError(error);
};

function parseMachine(values: MachineFormValues): MachineInput {
  const parsed = machineSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    throw new DbError("invalid_input", { fieldErrors });
  }
  return parsed.data;
}

const toColumns = (m: MachineInput) => ({
  category_id: m.categoryId,
  name: m.name,
  registration_no: m.registrationNo ?? null,
  make_model: m.makeModel ?? null,
  year_of_purchase: m.yearOfPurchase ?? null,
  status: m.status,
  default_unit_id: m.defaultUnitId ?? null,
  default_rate_paise: m.defaultRatePaise ?? null,
  notes: m.notes ?? null,
});

export async function listCatalog(
  client: AgriFleetClient,
  organizationId: string,
): Promise<Catalog> {
  const [cats, units] = await Promise.all([
    client
      .from("machine_categories")
      .select("id, code, name, active")
      .eq("organization_id", organizationId),
    client
      .from("billing_units")
      .select("id, code, name, active")
      .eq("organization_id", organizationId),
  ]);
  if (cats.error) fail(cats.error);
  if (units.error) fail(units.error);
  const order = (a: CatalogItem, b: CatalogItem) =>
    Number(a.code === null) - Number(b.code === null) ||
    (a.code ?? a.name ?? "").localeCompare(b.code ?? b.name ?? "");
  return {
    categories: [...(cats.data ?? [])].sort(order),
    units: [...(units.data ?? [])].sort(order),
  };
}

export async function listMachines(
  client: AgriFleetClient,
  organizationId: string,
  options: { includeRetired?: boolean } = {},
): Promise<readonly Machine[]> {
  let q = client.from("machines").select(MACHINE_COLUMNS).eq("organization_id", organizationId);
  if (!options.includeRetired) q = q.neq("status", "retired");
  const { data, error } = await q.order("name");
  if (error) fail(error);
  return (data ?? []).map(toMachine);
}

export async function getMachine(
  client: AgriFleetClient,
  organizationId: string,
  machineId: string,
): Promise<Machine | null> {
  const { data, error } = await client
    .from("machines")
    .select(MACHINE_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("id", machineId)
    .maybeSingle();
  if (error) fail(error);
  return data ? toMachine(data) : null;
}

export async function createMachine(
  client: AgriFleetClient,
  organizationId: string,
  values: MachineFormValues,
): Promise<Machine> {
  const m = parseMachine(values);
  const { data, error } = await client
    .from("machines")
    .insert({ organization_id: organizationId, ...toColumns(m) })
    .select(MACHINE_COLUMNS)
    .single();
  if (error) fail(error);
  if (!data) throw new DbError("unknown");
  return toMachine(data);
}

export async function updateMachine(
  client: AgriFleetClient,
  organizationId: string,
  machineId: string,
  values: MachineFormValues,
): Promise<Machine> {
  const m = parseMachine(values);
  const { data, error } = await client
    .from("machines")
    .update(toColumns(m))
    .eq("organization_id", organizationId)
    .eq("id", machineId)
    .select(MACHINE_COLUMNS)
    .maybeSingle();
  if (error) fail(error);
  // RLS hides rows the caller may not edit: same answer as "doesn't exist".
  if (!data) throw new DbError("not_found");
  return toMachine(data);
}

export async function addCatalogItem(
  client: AgriFleetClient,
  organizationId: string,
  kind: "category" | "unit",
  rawName: string,
): Promise<CatalogItem> {
  const parsed = catalogNameSchema.safeParse(rawName);
  if (!parsed.success) {
    throw new DbError("invalid_input", {
      fieldErrors: { name: parsed.error.issues[0]?.message ?? "errors.invalidInput" },
    });
  }
  const table = kind === "category" ? "machine_categories" : "billing_units";
  const { data, error } = await client
    .from(table)
    .insert({ organization_id: organizationId, name: parsed.data })
    .select("id, code, name, active")
    .single();
  if (error) fail(error);
  if (!data) throw new DbError("unknown");
  return data;
}

export async function setCatalogItemActive(
  client: AgriFleetClient,
  organizationId: string,
  kind: "category" | "unit",
  id: string,
  active: boolean,
): Promise<void> {
  const table = kind === "category" ? "machine_categories" : "billing_units";
  const { data, error } = await client
    .from(table)
    .update({ active })
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new DbError("not_found");
}
