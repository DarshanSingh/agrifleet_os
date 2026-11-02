import { listMachines, listMembers } from "@agrifleet/db";
import { todayIST } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { FuelForm } from "@/components/costs/fuel-form";
import { Alert } from "@/components/ui/alert";
import { machineOptions } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("fuel.new.title") };
}

export default async function NewFuelPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ machine?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { membership, supabase, can } = await orgPage(slug, "fuel:log");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const isManager = can("jobs:manage");
  const [machines, members] = await Promise.all([
    safe(listMachines(supabase, orgId)),
    isManager ? safe(listMembers(supabase, orgId)) : Promise.resolve(null),
  ]);
  const options = machines ? machineOptions(machines) : [];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link href={`/o/${slug}/fuel`} className="text-sm font-semibold text-brand-dark underline">
          ← {t("fuel.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{t("fuel.new.title")}</h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        {machines === null ? (
          <Alert tone="danger">{t("errors.unknown")}</Alert>
        ) : options.length === 0 ? (
          <Alert tone="info">{t("jobs.empty.needMachine")}</Alert>
        ) : (
          <FuelForm
            locale={locale}
            orgId={orgId}
            slug={slug}
            machines={options}
            today={todayIST()}
            {...(isUuid(sp.machine) ? { machineId: sp.machine } : {})}
            {...(isManager && members
              ? {
                  operators: members
                    .filter((m) => m.status === "active")
                    .map((m) => ({ value: m.userId, label: m.fullName })),
                }
              : {})}
          />
        )}
      </section>
    </div>
  );
}
