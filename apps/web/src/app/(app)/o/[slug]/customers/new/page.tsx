import type { Metadata } from "next";
import Link from "next/link";
import { CustomerForm } from "@/components/customers/customer-form";
import { getTranslator } from "@/lib/i18n-server";
import { orgPage, safeReturnTo } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("customers.new.title") };
}

export default async function NewCustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { slug } = await params;
  const returnTo = safeReturnTo(slug, (await searchParams).returnTo);
  const { membership } = await orgPage(slug, "customers:manage");
  const { locale, t } = await getTranslator();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={returnTo ?? `/o/${slug}/customers`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {returnTo ? t("jobs.new.title") : t("customers.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("customers.new.title")}
        </h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        <CustomerForm
          locale={locale}
          orgId={membership.organizationId}
          slug={slug}
          {...(returnTo ? { returnTo } : {})}
        />
      </section>
    </div>
  );
}
