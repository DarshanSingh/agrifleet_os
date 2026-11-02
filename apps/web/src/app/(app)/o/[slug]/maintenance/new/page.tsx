import { listMachines } from "@agrifleet/db";
import { todayIST } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { MaintenanceForm } from "@/components/costs/maintenance-form";
import { Alert } from "@/components/ui/alert";
import { machineOptions } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("maintenance.new.title") };
}

export default async function NewMaintenancePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ machine?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase, can } = await orgPage(slug, "maintenance:log");
  const { locale, t } = await getTranslator();
  const isManager = can("maintenance:view");
  const machines = await safe(listMachines(supabase, membership.organizationId));
  const options = machines ? machineOptions(machines) : [];
  const title = isManager ? t("maintenance.new.title") : t("maintenance.report.title");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/maintenance`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("maintenance.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{title}</h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        {machines === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : options.length === 0 ? (
          <Alert tone="info">{t("jobs.empty.needMachine")}</Alert>
        ) : (
          <MaintenanceForm
            locale={locale}
            orgId={membership.organizationId}
            slug={slug}
            mode={isManager ? "manager" : "operator"}
            machines={options}
            today={todayIST()}
            {...(isUuid(sp.machine) ? { initial: { machineId: sp.machine } } : {})}
          />
        )}
      </section>
    </div>
  );
}
