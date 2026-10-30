import { ORG_ROLES, type OrgRole } from "./roles";

/**
 * Permissions are `resource:action` strings.
 *
 * They describe what a role may attempt. Row scope (for example, an operator
 * seeing only jobs assigned to them) is enforced by RLS, not here.
 * The UI uses this matrix to hide what a user cannot do; the database decides
 * what they actually can do.
 */
export const PERMISSIONS = [
  "dashboard:view",

  "organization:manage",
  "organization:billing",
  "members:view",
  "members:manage",
  "audit:view",

  "machines:view",
  "machines:manage",

  "customers:view",
  "customers:manage",

  "jobs:view",
  "jobs:create",
  "jobs:manage",

  "operators:view",
  "operators:manage",

  "finance:view",
  "finance:manage",

  "fuel:view",
  "fuel:log",

  "maintenance:view",
  "maintenance:log",

  "reports:operations",
  "reports:financial",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL: readonly OrgRole[] = ORG_ROLES;
const OWNER_ADMIN: readonly OrgRole[] = ["owner", "admin"];
const MANAGERS: readonly OrgRole[] = ["owner", "admin", "fleet_manager"];
const MONEY: readonly OrgRole[] = ["owner", "admin", "accountant"];

/**
 * The permission matrix. Typed as an exhaustive Record so adding a permission
 * without deciding who holds it is a compile error.
 */
export const PERMISSION_MATRIX: Readonly<Record<Permission, readonly OrgRole[]>> = {
  "dashboard:view": ALL,

  "organization:manage": OWNER_ADMIN,
  "organization:billing": ["owner"],
  "members:view": MANAGERS,
  "members:manage": OWNER_ADMIN,
  "audit:view": OWNER_ADMIN,

  "machines:view": ALL,
  "machines:manage": MANAGERS,

  "customers:view": ["owner", "admin", "fleet_manager", "accountant"],
  "customers:manage": MANAGERS,

  "jobs:view": ALL,
  "jobs:create": ["owner", "admin", "fleet_manager", "operator"],
  "jobs:manage": MANAGERS,

  "operators:view": MANAGERS,
  "operators:manage": MANAGERS,

  "finance:view": MONEY,
  "finance:manage": MONEY,

  "fuel:view": ["owner", "admin", "fleet_manager", "accountant"],
  "fuel:log": ["owner", "admin", "fleet_manager", "operator"],

  "maintenance:view": MANAGERS,
  "maintenance:log": ["owner", "admin", "fleet_manager", "operator"],

  "reports:operations": MANAGERS,
  "reports:financial": MONEY,
};

export function hasPermission(role: OrgRole, permission: Permission): boolean {
  return PERMISSION_MATRIX[permission].includes(role);
}

export function hasAnyPermission(role: OrgRole, permissions: readonly Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

export function permissionsFor(role: OrgRole): readonly Permission[] {
  return PERMISSIONS.filter((p) => hasPermission(role, p));
}
