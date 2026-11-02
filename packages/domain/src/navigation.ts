import { hasAnyPermission, type Permission } from "./permissions";
import type { OrgRole } from "./roles";

/**
 * Navigation is data, not JSX, so web and mobile render the same structure
 * and tests can check it without a UI.
 *
 * Showing or hiding an item is presentation only. Every route must still check
 * permissions on the server, and RLS guards the data.
 */

export type NavSection = "main" | "operations" | "finance" | "organization";

/** `available` items have a built screen. `planned` items belong to later modules. */
export type NavStatus = "available" | "planned";

/** Icon names map to the icon set chosen in the UI packages. */
export type NavIcon =
  | "home"
  | "tractor"
  | "users"
  | "clipboard"
  | "hard-hat"
  | "wallet"
  | "fuel"
  | "wrench"
  | "chart"
  | "settings"
  | "user-cog";

export interface NavItem {
  readonly id: string;
  /** i18n key, resolved by `packages/i18n`. */
  readonly labelKey: string;
  /** Path relative to the organization root, e.g. `/jobs` → `/o/{orgSlug}/jobs`. */
  readonly path: string;
  readonly icon: NavIcon;
  readonly section: NavSection;
  /** Visible when the role holds ANY of these permissions. */
  readonly anyOf: readonly Permission[];
  readonly status: NavStatus;
  /**
   * Order for the phone bottom bar (lower comes first). Items without it never
   * appear in the bottom bar; they stay reachable from the "More" screen.
   */
  readonly mobilePriority?: number;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "dashboard",
    labelKey: "nav.dashboard",
    path: "/dashboard",
    icon: "home",
    section: "main",
    anyOf: ["dashboard:view"],
    status: "available",
    mobilePriority: 0,
  },
  {
    id: "jobs",
    labelKey: "nav.jobs",
    path: "/jobs",
    icon: "clipboard",
    section: "operations",
    anyOf: ["jobs:view"],
    status: "available",
    mobilePriority: 1,
  },
  {
    id: "machines",
    labelKey: "nav.machines",
    path: "/machines",
    icon: "tractor",
    section: "operations",
    anyOf: ["machines:view"],
    status: "available",
    mobilePriority: 2,
  },
  {
    id: "fuel",
    labelKey: "nav.fuel",
    path: "/fuel",
    icon: "fuel",
    section: "operations",
    anyOf: ["fuel:view", "fuel:log"],
    status: "available",
    mobilePriority: 3,
  },
  {
    id: "maintenance",
    labelKey: "nav.maintenance",
    path: "/maintenance",
    icon: "wrench",
    section: "operations",
    anyOf: ["maintenance:view", "maintenance:log"],
    status: "available",
    mobilePriority: 4,
  },
  {
    id: "customers",
    labelKey: "nav.customers",
    path: "/customers",
    icon: "users",
    section: "operations",
    anyOf: ["customers:view"],
    status: "available",
    mobilePriority: 5,
  },
  {
    id: "operators",
    labelKey: "nav.operators",
    path: "/operators",
    icon: "hard-hat",
    section: "operations",
    anyOf: ["operators:view"],
    status: "available",
  },
  {
    id: "finance",
    labelKey: "nav.finance",
    path: "/finance",
    icon: "wallet",
    section: "finance",
    anyOf: ["finance:view"],
    status: "available",
    mobilePriority: 6,
  },
  {
    id: "reports",
    labelKey: "nav.reports",
    path: "/reports",
    icon: "chart",
    section: "finance",
    anyOf: ["reports:operations", "reports:financial"],
    status: "available",
    mobilePriority: 7,
  },
  {
    id: "members",
    labelKey: "nav.members",
    path: "/settings/members",
    icon: "user-cog",
    section: "organization",
    anyOf: ["members:view"],
    status: "available",
  },
  {
    id: "settings",
    labelKey: "nav.settings",
    path: "/settings",
    icon: "settings",
    section: "organization",
    anyOf: ["organization:manage"],
    status: "available",
  },
];

export const NAV_SECTION_ORDER: readonly NavSection[] = [
  "main",
  "operations",
  "finance",
  "organization",
];

export interface NavOptions {
  /** Include items from modules not built yet (shown as "coming soon"). Default false. */
  readonly includePlanned?: boolean;
}

/** All nav items a role may see, in configured order. */
export function navigationFor(role: OrgRole, options: NavOptions = {}): readonly NavItem[] {
  const includePlanned = options.includePlanned ?? false;
  return NAV_ITEMS.filter(
    (item) => (includePlanned || item.status === "available") && hasAnyPermission(role, item.anyOf),
  );
}

export interface NavGroup {
  readonly section: NavSection;
  readonly labelKey: string;
  readonly items: readonly NavItem[];
}

/** Sidebar groups for desktop and tablet. Empty sections are dropped. */
export function navigationGroupsFor(role: OrgRole, options: NavOptions = {}): readonly NavGroup[] {
  const items = navigationFor(role, options);
  return NAV_SECTION_ORDER.map((section) => ({
    section,
    labelKey: `nav.section.${section}`,
    items: items.filter((i) => i.section === section),
  })).filter((g) => g.items.length > 0);
}

/** Maximum bottom-bar slots on phones, including the "More" tab. */
export const MOBILE_TAB_LIMIT = 5;

export interface MobileTabs {
  readonly tabs: readonly NavItem[];
  /** True when some visible items did not fit and a "More" tab is needed. */
  readonly hasMore: boolean;
}

/**
 * Bottom-bar tabs for phones. If everything fits, all items are tabs.
 * Otherwise the first (limit - 1) by priority become tabs and the rest go to "More".
 */
export function mobileTabsFor(role: OrgRole, options: NavOptions = {}): MobileTabs {
  const visible = navigationFor(role, options);
  const ranked = visible
    .filter((i) => i.mobilePriority !== undefined)
    .toSorted((a, b) => (a.mobilePriority ?? 0) - (b.mobilePriority ?? 0));

  if (ranked.length === visible.length && ranked.length <= MOBILE_TAB_LIMIT) {
    return { tabs: ranked, hasMore: false };
  }
  return { tabs: ranked.slice(0, MOBILE_TAB_LIMIT - 1), hasMore: true };
}

/**
 * Whether a role may open a path. Use it for UI redirects; server routes must
 * also check permissions themselves.
 * Matches the most specific nav item whose path prefixes the given path.
 */
export function canAccessPath(role: OrgRole, path: string): boolean {
  const match = NAV_ITEMS.filter((i) => path === i.path || path.startsWith(`${i.path}/`)).toSorted(
    (a, b) => b.path.length - a.path.length,
  )[0];
  if (!match) return false;
  return hasAnyPermission(role, match.anyOf);
}
