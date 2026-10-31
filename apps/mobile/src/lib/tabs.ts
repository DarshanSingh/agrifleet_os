import { mobileTabsFor, NAV_ITEMS, type NavIcon, type OrgRole } from "@agrifleet/domain";

/**
 * Every screen that can appear in the bottom bar. Expo Router needs tab screens
 * declared up front; roles then hide the ones they can't see (href: null).
 * Order and visibility come from packages/domain, same as the web app.
 */
export const TAB_SCREENS = [
  "dashboard",
  "jobs",
  "machines",
  "fuel",
  "maintenance",
  "more",
] as const;
export type TabScreen = (typeof TAB_SCREENS)[number];

export interface TabPlan {
  visible: readonly TabScreen[];
  labels: Readonly<Record<TabScreen, string>>;
  icons: Readonly<Record<TabScreen, NavIcon | "more">>;
}

const LABEL_KEY: Record<TabScreen, string> = {
  dashboard: "nav.dashboard",
  jobs: "nav.jobs",
  machines: "nav.machines",
  fuel: "nav.fuel",
  maintenance: "nav.maintenance",
  more: "nav.more",
};

export function planTabs(role: OrgRole, t: (key: string) => string): TabPlan {
  const { tabs, hasMore } = mobileTabsFor(role, { includePlanned: true });
  const ids = tabs
    .map((i) => i.id)
    .filter((id): id is TabScreen => (TAB_SCREENS as readonly string[]).includes(id));
  const visible: TabScreen[] = hasMore ? [...ids, "more"] : ids;

  const icons = Object.fromEntries(
    TAB_SCREENS.map((s) => [
      s,
      s === "more" ? "more" : (NAV_ITEMS.find((i) => i.id === s)?.icon ?? "home"),
    ]),
  ) as Record<TabScreen, NavIcon | "more">;
  const labels = Object.fromEntries(TAB_SCREENS.map((s) => [s, t(LABEL_KEY[s])])) as Record<
    TabScreen,
    string
  >;

  return { visible, labels, icons };
}
