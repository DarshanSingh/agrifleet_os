import { isOrgRole, type OrgRole } from "@agrifleet/domain";
import {
  createOrganizationSchema,
  type CreateOrganizationFormValues,
  type Locale,
} from "@agrifleet/validation";
import type { AgriFleetClient } from "./client";
import type { Database } from "./database.types";
import { DbError, toDbError } from "./errors";

type CreateOrgArgs = Database["public"]["Functions"]["create_organization"]["Args"];

export interface Organization {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly stateCode: string | null;
  readonly district: string | null;
  readonly defaultLocale: Locale;
  readonly status: "active" | "suspended";
  readonly createdAt: string;
}

export interface Membership {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly slug: string;
  readonly role: OrgRole;
  readonly organizationStatus: "active" | "suspended";
  readonly defaultLocale: Locale;
  readonly joinedAt: string;
}

const asLocale = (v: string): Locale => (v === "en" ? "en" : "hi");
const asStatus = (v: string): "active" | "suspended" => (v === "active" ? "active" : "suspended");

/**
 * Create an organization owned by the signed-in user.
 * Input is validated here first (same rules as the database), so obviously bad
 * input never makes a network call. The database re-validates everything.
 */
export async function createOrganization(
  client: AgriFleetClient,
  values: CreateOrganizationFormValues,
): Promise<Organization> {
  const parsed = createOrganizationSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      fieldErrors[field] ??= issue.message;
    }
    throw new DbError("invalid_input", { fieldErrors });
  }

  const input = parsed.data;
  const args: CreateOrgArgs = { p_name: input.name, p_default_locale: input.defaultLocale };
  if (input.slug !== undefined) args.p_slug = input.slug;
  if (input.stateCode !== undefined) args.p_state_code = input.stateCode;
  if (input.district !== undefined) args.p_district = input.district;

  const { data, error } = await client.rpc("create_organization", args);
  if (error) throw toDbError(error);
  if (!data) throw new DbError("unknown");

  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    stateCode: data.state_code,
    district: data.district,
    defaultLocale: asLocale(data.default_locale),
    status: asStatus(data.status),
    createdAt: data.created_at,
  };
}

/** Active organizations of the signed-in user, oldest membership first. */
export async function listMyMemberships(client: AgriFleetClient): Promise<readonly Membership[]> {
  const { data, error } = await client.rpc("my_memberships");
  if (error) throw toDbError(error);

  // A role the app doesn't know (e.g. added by a newer migration) is skipped
  // rather than guessed, so it can never grant extra navigation.
  return (data ?? []).flatMap((row) =>
    isOrgRole(row.role)
      ? [
          {
            organizationId: row.organization_id,
            organizationName: row.organization_name,
            slug: row.slug,
            role: row.role,
            organizationStatus: asStatus(row.organization_status),
            defaultLocale: asLocale(row.default_locale),
            joinedAt: row.joined_at,
          },
        ]
      : [],
  );
}
