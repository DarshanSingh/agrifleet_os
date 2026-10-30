/**
 * Organization roles. These strings are stored in `organization_members.role`
 * and must match the database check constraint added in migration 0001.
 *
 * The SaaS Super Admin is deliberately NOT an organization role. It lives in
 * the `platform_admins` table and never grants access to tenant data paths.
 */
export const ORG_ROLES = ["owner", "admin", "fleet_manager", "accountant", "operator"] as const;

export type OrgRole = (typeof ORG_ROLES)[number];

/** Narrow an untrusted value (DB row, cookie, URL) to an OrgRole. */
export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === "string" && (ORG_ROLES as readonly string[]).includes(value);
}

/** i18n keys for role names, resolved by `packages/i18n`. */
export const ROLE_LABEL_KEYS: Readonly<Record<OrgRole, string>> = {
  owner: "roles.owner",
  admin: "roles.admin",
  fleet_manager: "roles.fleetManager",
  accountant: "roles.accountant",
  operator: "roles.operator",
};

/**
 * Which roles an actor may grant or remove.
 *
 * - Owners manage everyone, including other owners. The database must still
 *   refuse to remove the last owner of an organization.
 * - Admins manage staff roles but cannot create, demote or remove owners or admins.
 * - Everyone else manages no one.
 *
 * The same rule must be enforced inside the role-change RPC (Module 2).
 * This function is for UI decisions only and is not a security boundary.
 */
const ASSIGNABLE_ROLES: Readonly<Record<OrgRole, readonly OrgRole[]>> = {
  owner: ORG_ROLES,
  admin: ["fleet_manager", "accountant", "operator"],
  fleet_manager: [],
  accountant: [],
  operator: [],
};

export function assignableRoles(actor: OrgRole): readonly OrgRole[] {
  return ASSIGNABLE_ROLES[actor];
}

/**
 * Whether `actor` may change a member from `from` to `to`.
 * The actor must be allowed to manage both the current and the new role.
 */
export function canChangeRole(actor: OrgRole, from: OrgRole, to: OrgRole): boolean {
  if (from === to) return false;
  const allowed = ASSIGNABLE_ROLES[actor];
  return allowed.includes(from) && allowed.includes(to);
}
