import type { Metadata } from "next";
import { CreateOrgForm } from "@/components/org/create-org-form";
import { SimpleHeader } from "@/components/simple-header";
import { getTranslator } from "@/lib/i18n-server";
import { orgPath } from "@/lib/routes";
import { getSessionContext } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("onboarding.title") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function OnboardingPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await getTranslator();
  const { memberships } = await getSessionContext();
  const from = (await searchParams)["from"];

  // Offer "Cancel" only when the user already belongs to a business to go back to.
  const back =
    memberships?.find((m) => m.slug === (Array.isArray(from) ? from[0] : from)) ?? memberships?.[0];

  return (
    <div className="flex min-h-dvh flex-col">
      <SimpleHeader locale={locale} />
      <main className="flex flex-1 justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-lg rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-ink">{t("onboarding.title")}</h1>
          <p className="mt-1.5 mb-6 text-ink-muted">{t("onboarding.subtitle")}</p>
          <CreateOrgForm locale={locale} {...(back ? { cancelHref: orgPath(back.slug) } : {})} />
        </div>
      </main>
    </div>
  );
}
