import { customerSchema, type CustomerFormValues } from "@agrifleet/validation";
import type { AgriFleetClient } from "./client";
import { DbError } from "./errors";
import { failWrite, parseOrThrow, searchTerm } from "./shared";

export interface Customer {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly village: string | null;
  readonly notes: string | null;
  readonly active: boolean;
  readonly createdAt: string;
}

const COLUMNS = "id, name, phone, village, notes, active, created_at";

interface Row {
  id: string;
  name: string;
  phone: string | null;
  village: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
}

const toCustomer = (r: Row): Customer => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  village: r.village,
  notes: r.notes,
  active: r.active,
  createdAt: r.created_at,
});

export async function listCustomers(
  client: AgriFleetClient,
  organizationId: string,
  options: { search?: string; includeInactive?: boolean; limit?: number } = {},
): Promise<readonly Customer[]> {
  let q = client.from("customers").select(COLUMNS).eq("organization_id", organizationId);
  if (!options.includeInactive) q = q.eq("active", true);
  const term = searchTerm(options.search ?? "");
  if (term) {
    const digits = term.replace(/\D/g, "");
    q = q.or(
      [
        `name.ilike.*${term}*`,
        `village.ilike.*${term}*`,
        ...(digits.length >= 4 ? [`phone.like.*${digits}*`] : []),
      ].join(","),
    );
  }
  const { data, error } = await q.order("name").limit(options.limit ?? 200);
  if (error) failWrite(error);
  return (data ?? []).map(toCustomer);
}

export async function getCustomer(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
): Promise<Customer | null> {
  const { data, error } = await client
    .from("customers")
    .select(COLUMNS)
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (error) failWrite(error);
  return data ? toCustomer(data) : null;
}

const columns = (c: ReturnType<typeof parse>) => ({
  name: c.name,
  phone: c.phone ?? null,
  village: c.village ?? null,
  notes: c.notes ?? null,
});
const parse = (v: CustomerFormValues) => parseOrThrow(customerSchema, v);

export async function createCustomer(
  client: AgriFleetClient,
  organizationId: string,
  values: CustomerFormValues,
): Promise<Customer> {
  const c = parse(values);
  const { data, error } = await client
    .from("customers")
    .insert({ organization_id: organizationId, ...columns(c) })
    .select(COLUMNS)
    .single();
  if (error) failWrite(error);
  if (!data) throw new DbError("unknown");
  return toCustomer(data);
}

export async function updateCustomer(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
  values: CustomerFormValues,
): Promise<Customer> {
  const c = parse(values);
  const { data, error } = await client
    .from("customers")
    .update(columns(c))
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
  return toCustomer(data);
}

export async function setCustomerActive(
  client: AgriFleetClient,
  organizationId: string,
  id: string,
  active: boolean,
): Promise<void> {
  const { data, error } = await client
    .from("customers")
    .update({ active })
    .eq("organization_id", organizationId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) failWrite(error);
  if (!data) throw new DbError("not_found");
}
