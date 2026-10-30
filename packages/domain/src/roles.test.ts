import { describe, expect, it } from "vitest";
import { ORG_ROLES, ROLE_LABEL_KEYS, assignableRoles, canChangeRole, isOrgRole } from "./roles";

describe("isOrgRole", () => {
  it.each(ORG_ROLES)("accepts %s", (role) => {
    expect(isOrgRole(role)).toBe(true);
  });

  it.each(["super_admin", "OWNER", "", " owner", null, undefined, 1, {}])("rejects %j", (value) => {
    expect(isOrgRole(value)).toBe(false);
  });

  it("does not treat the platform super admin as an org role", () => {
    expect(isOrgRole("super_admin")).toBe(false);
    expect(ORG_ROLES).not.toContain("super_admin");
  });
});

describe("role labels", () => {
  it("has an i18n key for every role", () => {
    for (const role of ORG_ROLES) expect(ROLE_LABEL_KEYS[role]).toMatch(/^roles\./);
  });
});

describe("role assignment", () => {
  it("lets owners manage every role", () => {
    expect(assignableRoles("owner")).toEqual(ORG_ROLES);
  });

  it("lets admins manage staff but not owners or admins", () => {
    expect(assignableRoles("admin")).toEqual(["fleet_manager", "accountant", "operator"]);
    expect(canChangeRole("admin", "operator", "fleet_manager")).toBe(true);
    expect(canChangeRole("admin", "operator", "admin")).toBe(false);
    expect(canChangeRole("admin", "operator", "owner")).toBe(false);
    expect(canChangeRole("admin", "owner", "operator")).toBe(false);
    expect(canChangeRole("admin", "admin", "operator")).toBe(false);
  });

  it.each(["fleet_manager", "accountant", "operator"] as const)(
    "gives %s no role management",
    (role) => {
      expect(assignableRoles(role)).toEqual([]);
      for (const from of ORG_ROLES)
        for (const to of ORG_ROLES) expect(canChangeRole(role, from, to)).toBe(false);
    },
  );

  it("treats a no-op change as not a change", () => {
    expect(canChangeRole("owner", "operator", "operator")).toBe(false);
  });
});
