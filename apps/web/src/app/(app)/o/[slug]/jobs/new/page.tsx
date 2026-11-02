import { todayIST } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { JobForm } from "@/components/jobs/job-form";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";
import { jobFormData } from "../form-data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("jobs.new.title") };
}

export default async function NewJobPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ customer?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase, can } = await orgPage(slug, "jobs:create");
  const { locale, t } = await getTranslator();
  const isManager = can("jobs:manage");
  const data = await safe(jobFormData(supabase, membership.organizationId, isManager, t));
  const customerId = isManager && isUuid(sp.customer) ? sp.customer : undefined;
  const title = isManager ? t("jobs.new.title") : t("jobs.log.title");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link href={`/o/${slug}/jobs`} className="text-sm font-semibold text-brand-dark underline">
          ← {t("jobs.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{title}</h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        {data === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : data.machines.length === 0 ? (
          <Alert tone="info">{t("jobs.empty.needMachine")}</Alert>
        ) : (
          <JobForm
            locale={locale}
            orgId={membership.organizationId}
            slug={slug}
            mode={isManager ? "manager" : "operator"}
            machines={data.machines}
            units={data.units}
            customers={data.customers}
            operators={data.operators}
            today={todayIST()}
            {...(customerId ? { initial: { customerId } } : {})}
          />
        )}
      </section>
    </div>
  );
}
