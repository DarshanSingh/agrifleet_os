import Link from "next/link";
import { LanguageSwitch } from "@/components/language-switch";
import { NavIcon } from "@/components/shell/nav-icon";
import { getTranslator } from "@/lib/i18n-server";
import { buildNav, getOrgContext } from "@/lib/org-context";

/** Phone "More" screen: every menu item the role may see, plus language. */
export default async function MorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership } = await getOrgContext(slug);
  const { locale, t } = await getTranslator();
  const { groups } = buildNav(membership.role, slug, t);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-ink">{t("nav.more")}</h1>
      {groups.map((g, i) => (
        <section key={g.label ?? i}>
          {g.label ? (
            <h2 className="mb-2 text-sm font-semibold text-ink-muted">{g.label}</h2>
          ) : null}
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
            {g.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="flex min-h-14 items-center gap-3 px-4 hover:bg-canvas"
                >
                  <NavIcon name={item.icon} className="size-5 text-brand-dark" />
                  <span className="flex-1 font-medium text-ink">{item.label}</span>
                  {item.soon ? (
                    <span className="text-xs font-semibold text-ink-muted">
                      {t("nav.comingSoon")}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink-muted">{t("lang.label")}</h2>
        <LanguageSwitch locale={locale} />
      </section>
    </div>
  );
}
