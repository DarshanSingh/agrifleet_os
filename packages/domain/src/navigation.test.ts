import { describe, expect, it } from "vitest";
import {
  MOBILE_TAB_LIMIT,
  NAV_ITEMS,
  NAV_SECTION_ORDER,
  canAccessPath,
  mobileTabsFor,
  navigationFor,
  navigationGroupsFor,
} from "./navigation";
import { PERMISSIONS } from "./permissions";
import { ORG_ROLES } from "./roles";

const ids = (items: readonly { id: string }[]) => items.map((i) => i.id);

describe("nav config integrity", () => {
  it("has unique ids and paths", () => {
    expect(new Set(ids(NAV_ITEMS)).size).toBe(NAV_ITEMS.length);
    expect(new Set(NAV_ITEMS.map((i) => i.path)).size).toBe(NAV_ITEMS.length);
  });

  it("requires at least one known permission per item", () => {
    for (const item of NAV_ITEMS) {
      expect(item.anyOf.length).toBeGreaterThan(0);
      for (const p of item.anyOf) expect(PERMISSIONS).toContain(p);
    }
  });

  it("uses org-relative paths and nav.* label keys", () => {
    for (const item of NAV_ITEMS) {
      expect(item.path).toMatch(/^\/[a-z/-]+$/);
      expect(item.labelKey).toMatch(/^nav\./);
      expect(NAV_SECTION_ORDER).toContain(item.section);
    }
  });

  it("has unique mobile priorities", () => {
    const priorities = NAV_ITEMS.flatMap((i) =>
      i.mobilePriority === undefined ? [] : [i.mobilePriority],
    );
    expect(new Set(priorities).size).toBe(priorities.length);
  });
});

describe("navigationFor", () => {
  it("shows only built screens by default", () => {
    for (const role of ORG_ROLES) {
      const built = [
        "dashboard",
        "jobs",
        "machines",
        "fuel",
        "maintenance",
        "customers",
        "finance",
        "reports",
        "operators",
        "members",
        "settings",
      ];
      const expected = navigationFor(role, { includePlanned: true })
        .map((i) => i.id)
        .filter((id) => built.includes(id));
      expect(ids(navigationFor(role))).toEqual(expected);
    }
  });

  it("shows the owner every planned module", () => {
    expect(ids(navigationFor("owner", { includePlanned: true }))).toEqual(ids(NAV_ITEMS));
  });

  it("gives operators a field-only menu", () => {
    expect(ids(navigationFor("operator", { includePlanned: true }))).toEqual([
      "dashboard",
      "jobs",
      "machines",
      "fuel",
      "maintenance",
    ]);
  });

  it("gives accountants money screens but no staff or settings", () => {
    const accountant = ids(navigationFor("accountant", { includePlanned: true }));
    expect(accountant).toEqual(expect.arrayContaining(["finance", "reports", "customers", "fuel"]));
    expect(accountant).not.toContain("operators");
    expect(accountant).not.toContain("members");
    expect(accountant).not.toContain("settings");
    expect(accountant).not.toContain("maintenance");
  });

  it("hides finance from fleet managers but keeps reports", () => {
    const fm = ids(navigationFor("fleet_manager", { includePlanned: true }));
    expect(fm).not.toContain("finance");
    expect(fm).toContain("reports");
    expect(fm).toContain("operators");
  });
});

describe("navigationGroupsFor", () => {
  it("drops empty sections and keeps section order", () => {
    const groups = navigationGroupsFor("operator", { includePlanned: true });
    expect(groups.map((g) => g.section)).toEqual(["main", "operations"]);
    expect(groups[0]?.labelKey).toBe("nav.section.main");
  });
});

describe("mobileTabsFor", () => {
  it.each(ORG_ROLES)("never exceeds the tab limit for %s", (role) => {
    const { tabs, hasMore } = mobileTabsFor(role, { includePlanned: true });
    expect(tabs.length + (hasMore ? 1 : 0)).toBeLessThanOrEqual(MOBILE_TAB_LIMIT);
    expect(tabs[0]?.id).toBe("dashboard");
  });

  it("fits an operator's whole menu without a More tab", () => {
    const { tabs, hasMore } = mobileTabsFor("operator", { includePlanned: true });
    expect(hasMore).toBe(false);
    expect(ids(tabs)).toEqual(["dashboard", "jobs", "machines", "fuel", "maintenance"]);
  });

  it("moves overflow behind More for the owner", () => {
    const { tabs, hasMore } = mobileTabsFor("owner", { includePlanned: true });
    expect(hasMore).toBe(true);
    expect(ids(tabs)).toEqual(["dashboard", "jobs", "machines", "fuel"]);
  });
});

describe("canAccessPath", () => {
  it("matches nested paths to the most specific item", () => {
    // /settings/members needs members:view; /settings needs organization:manage.
    expect(canAccessPath("fleet_manager", "/settings/members")).toBe(true);
    expect(canAccessPath("fleet_manager", "/settings")).toBe(false);
    expect(canAccessPath("fleet_manager", "/settings/billing")).toBe(false);
  });

  it("blocks operators from finance, including sub-paths", () => {
    expect(canAccessPath("operator", "/finance")).toBe(false);
    expect(canAccessPath("operator", "/finance/payments/123")).toBe(false);
  });

  it("does not match on a shared prefix alone", () => {
    expect(canAccessPath("operator", "/jobsexport")).toBe(false);
  });

  it("denies unknown paths", () => {
    expect(canAccessPath("owner", "/unknown")).toBe(false);
  });
});
