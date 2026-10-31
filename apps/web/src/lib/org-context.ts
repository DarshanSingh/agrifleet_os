import "server-only";
import type { Membership } from "@agrifleet/db";
import { mobileTabsFor, navigationFor, navigationGroupsFor, type OrgRole } from "@agrifleet/domain";
import type { Translate } from "@agrifleet/i18n";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { NavEntry, NavGroupEntry } from "@/components/shell/nav-links";
import { getSessionContext } from "@/lib/session";

export interface OrgContext {
  membership: Membership;
  memberships: readonly Membership[];
}

/**
 * The caller's membership in the organization named by the URL slug.
 * Not a member (or no such org) -> 404, so URLs can't be used to probe which
 * businesses exist. memberships === null (load failure) -> thrown, caught by
 * the error boundary, never treated as "no access".
 */
export const getOrgContext = cache(async (slug: string): Promise<OrgContext> => {
  const { memberships } = await getSessionContext();
  if (memberships === null) throw new Error("memberships_unavailable");
  const membership = memberships.find((m) => m.slug === slug);
  if (!membership) notFound();
  return { membership, memberships };
});

/** Navigation for a role, translated and pointed at this organization. */
export function buildNav(role: OrgRole, slug: string, t: Translate) {
  const base = `/o/${slug}`;
  const entry = (i: ReturnType<typeof navigationFor>[number]): NavEntry => ({
    id: i.id,
    href: `${base}${i.path}`,
    label: t(i.labelKey),
    icon: i.icon,
    soon: i.status === "planned",
  });

  const groups: NavGroupEntry[] = navigationGroupsFor(role, { includePlanned: true }).map((g) => ({
    label: g.section === "main" ? null : t(g.labelKey),
    items: g.items.map(entry),
  }));

  const { tabs, hasMore } = mobileTabsFor(role, { includePlanned: true });
  const bottom: NavEntry[] = tabs.map(entry);
  if (hasMore) {
    bottom.push({
      id: "more",
      href: `${base}/more`,
      label: t("nav.more"),
      icon: "more",
      soon: false,
    });
  }

  return { groups, bottom, all: navigationFor(role, { includePlanned: true }).map(entry) };
}
