import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  PERMISSION_MATRIX,
  hasAnyPermission,
  hasPermission,
  permissionsFor,
} from "./permissions";
import { ORG_ROLES } from "./roles";

describe("permission matrix integrity", () => {
  it("covers every permission exactly", () => {
    expect(Object.keys(PERMISSION_MATRIX).toSorted()).toEqual([...PERMISSIONS].toSorted());
  });

  it("only grants known roles", () => {
    for (const roles of Object.values(PERMISSION_MATRIX))
      for (const r of roles) expect(ORG_ROLES).toContain(r);
  });

  it("uses resource:action names", () => {
    for (const p of PERMISSIONS) expect(p).toMatch(/^[a-z]+:[a-z]+$/);
  });

  it("gives the owner every permission", () => {
    expect(permissionsFor("owner")).toEqual(PERMISSIONS);
  });

  it("gives every role the dashboard", () => {
    for (const role of ORG_ROLES) expect(hasPermission(role, "dashboard:view")).toBe(true);
  });
});

// Explicit expectations per role. A change to who can see money or manage
// people must show up as a failing test, not a silent config edit.
describe("role boundaries", () => {
  it("keeps billing with the owner only", () => {
    for (const role of ORG_ROLES)
      expect(hasPermission(role, "organization:billing")).toBe(role === "owner");
  });

  it("keeps money away from fleet managers and operators", () => {
    for (const role of ["fleet_manager", "operator"] as const) {
      expect(hasPermission(role, "finance:view")).toBe(false);
      expect(hasPermission(role, "finance:manage")).toBe(false);
      expect(hasPermission(role, "reports:financial")).toBe(false);
    }
  });

  it("lets accountants handle money but not machines or staff", () => {
    expect(hasPermission("accountant", "finance:manage")).toBe(true);
    expect(hasPermission("accountant", "reports:financial")).toBe(true);
    expect(hasPermission("accountant", "machines:manage")).toBe(false);
    expect(hasPermission("accountant", "members:manage")).toBe(false);
    expect(hasPermission("accountant", "jobs:create")).toBe(false);
  });

  it("limits operators to field entry", () => {
    expect(permissionsFor("operator")).toEqual([
      "dashboard:view",
      "machines:view",
      "jobs:view",
      "jobs:create",
      "fuel:log",
      "maintenance:log",
    ]);
  });

  it("restricts member management and audit to owner and admin", () => {
    for (const role of ORG_ROLES) {
      const expected = role === "owner" || role === "admin";
      expect(hasPermission(role, "members:manage")).toBe(expected);
      expect(hasPermission(role, "audit:view")).toBe(expected);
    }
  });
});

describe("hasAnyPermission", () => {
  it("is true if any permission matches", () => {
    expect(hasAnyPermission("operator", ["finance:view", "fuel:log"])).toBe(true);
  });

  it("is false for an empty list", () => {
    expect(hasAnyPermission("owner", [])).toBe(false);
  });
});
