import { getOrganization } from "@agrifleet/db";
import type { Metadata } from "next";
import Link from "next/link";
import { OrgSettingsForm } from "@/components/org/org-settings-form";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("settings.title") };
}

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { membership, supabase, can } = await orgPage(slug, "organization:manage");
  const { locale, t } = await getTranslator();
  const org = await safe(getOrganization(supabase, membership.organizationId));

  const more = [
    can("members:view")
      ? { href: `/o/${slug}/settings/members`, label: t("settings.more.team") }
      : null,
    can("machines:manage")
      ? { href: `/o/${slug}/machines/catalog`, label: t("settings.more.machines") }
      : null,
    can("finance:manage")
      ? { href: `/o/${slug}/finance/categories`, label: t("settings.more.expenses") }
      : null,
  ].filter((x): x is { href: string; label: string } => x !== null);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t("settings.title")}
        </h1>
        <p className="mt-1 max-w-prose text-ink-muted">{t("settings.subtitle")}</p>
      </header>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-ink">{t("settings.business.title")}</h2>
        {org === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : (
          <>
            <div className="mb-5 rounded-[var(--radius-control)] bg-canvas px-4 py-3">
              <p className="text-sm font-semibold text-ink">{t("settings.webAddress")}</p>
              <p className="font-mono text-ink">/o/{org.slug}</p>
              <p className="mt-1 text-sm text-ink-muted">{t("settings.webAddress.hint")}</p>
            </div>
            <OrgSettingsForm
              locale={locale}
              orgId={org.id}
              initial={{
                name: org.name,
                stateCode: org.stateCode ?? "",
                district: org.district ?? "",
                defaultLocale: org.defaultLocale,
              }}
            />
          </>
        )}
      </section>
      {more.length > 0 ? (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="font-semibold text-ink">{t("settings.more.title")}</h2>
          <ul className="mt-2 divide-y divide-line">
            {more.map((m) => (
              <li key={m.href}>
                <Link
                  href={m.href}
                  className="flex min-h-12 items-center justify-between py-2 font-medium text-ink hover:text-brand-dark"
                >
                  {m.label} <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
