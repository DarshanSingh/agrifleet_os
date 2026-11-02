import { getMaintenance, listMachines } from "@agrifleet/db";
import { paiseToRupeesInput, todayIST } from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MaintenanceForm } from "@/components/costs/maintenance-form";
import { machineOptions } from "@/lib/costs-view";
import { getTranslator } from "@/lib/i18n-server";
import { isUuid } from "@/lib/machines-view";
import { orgPage, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("maintenance.edit.title") };
}

export default async function EditMaintenancePage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const { membership, supabase } = await orgPage(slug, "maintenance:view");
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const r = await getMaintenance(supabase, orgId, id);
  if (!r || r.voidedAt) notFound();
  const machines = (await safe(listMachines(supabase, orgId, { includeRetired: true }))) ?? [];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/maintenance/${r.id}`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("maintenance.details")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {t("maintenance.edit.title")}
        </h1>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        <MaintenanceForm
          locale={locale}
          orgId={orgId}
          slug={slug}
          mode="manager"
          recordId={r.id}
          machines={machineOptions(machines, r.machineId)}
          today={todayIST()}
          initial={{
            machineId: r.machineId,
            kind: r.kind,
            status: r.status,
            reportedOn: r.reportedOn,
            fixedOn: r.fixedOn ?? todayIST(),
            description: r.description,
            cost: r.costPaise !== null ? paiseToRupeesInput(r.costPaise) : "",
            vendor: r.vendor ?? "",
          }}
        />
      </section>
    </div>
  );
}
