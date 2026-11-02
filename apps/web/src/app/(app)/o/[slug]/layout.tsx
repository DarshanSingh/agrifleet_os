import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { LanguageSwitch } from "@/components/language-switch";
import { OrgSwitcher } from "@/components/org/org-switcher";
import { RememberOrg } from "@/components/org/remember-org";
import { BottomNav, SidebarNav } from "@/components/shell/nav-links";
import { SignOutButton } from "@/components/sign-out-button";
import { getTranslator } from "@/lib/i18n-server";
import { buildNav, getOrgContext } from "@/lib/org-context";

export default async function OrgLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { membership, memberships } = await getOrgContext(slug);
  const { locale, t } = await getTranslator();
  const nav = buildNav(membership.role, slug, t);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-line bg-surface lg:flex lg:min-h-dvh lg:flex-col lg:gap-6 lg:px-3 lg:py-4">
        <div className="flex items-center gap-2 px-2">
          <BrandMark className="size-8" />
          <span className="font-bold tracking-tight text-ink">AgriFleet OS</span>
        </div>
        <SidebarNav
          groups={nav.groups}
          soonLabel={t("nav.comingSoon")}
          ariaLabel={t("nav.mainLabel")}
        />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
          <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark className="size-8 shrink-0 lg:hidden" />
              <OrgSwitcher current={membership} memberships={memberships} t={t} />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden sm:block">
                <LanguageSwitch locale={locale} />
              </div>
              <SignOutButton locale={locale} />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 sm:px-6 lg:pb-10">
          {children}
        </main>
      </div>

      <BottomNav items={nav.bottom} ariaLabel={t("nav.mainLabel")} />
      <RememberOrg slug={membership.slug} />
    </div>
  );
}
