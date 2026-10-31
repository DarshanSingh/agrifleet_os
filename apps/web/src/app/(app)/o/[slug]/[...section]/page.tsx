import { canAccessPath, NAV_ITEMS } from "@agrifleet/domain";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NavIcon } from "@/components/shell/nav-icon";
import { getTranslator } from "@/lib/i18n-server";
import { getOrgContext } from "@/lib/org-context";

/**
 * Placeholder for modules not built yet (jobs, machines, ...).
 * Access is checked on the server with the same rules as the menu, so an
 * operator who types /o/<slug>/finance gets a 404, not the page.
 */
export default async function ModulePage({
  params,
}: {
  params: Promise<{ slug: string; section: string[] }>;
}) {
  const { slug, section } = await params;
  const { membership } = await getOrgContext(slug);
  const path = `/${section.join("/")}`;

  if (!canAccessPath(membership.role, path)) notFound();
  const item = NAV_ITEMS.filter((i) => path === i.path || path.startsWith(`${i.path}/`)).sort(
    (a, b) => b.path.length - a.path.length,
  )[0];
  if (!item || item.status !== "planned") notFound();

  const { t } = await getTranslator();
  const name = t(item.labelKey);

  return (
    <div className="flex flex-col items-center py-12 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-brand-tint text-brand-dark">
        <NavIcon name={item.icon} className="size-8" />
      </span>
      <h1 className="mt-5 text-2xl font-bold text-ink">
        {t("comingSoon.title", { module: name })}
      </h1>
      <p className="mt-2 max-w-md text-ink-muted">{t("comingSoon.body")}</p>
      <Link
        href={`/o/${slug}/dashboard`}
        className="mt-6 inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
      >
        {t("comingSoon.back")}
      </Link>
    </div>
  );
}
