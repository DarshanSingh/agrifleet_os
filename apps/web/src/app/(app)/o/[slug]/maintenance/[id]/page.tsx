import { getMaintenance, listMachines } from "@agrifleet/db";
import {
  formatDateIN,
  formatINR,
  maintenanceKindLabelKey,
  maintenanceStatusLabelKey,
} from "@agrifleet/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VoidButton } from "@/components/costs/void-button";
import { getTranslator } from "@/lib/i18n-server";
import { machineName } from "@/lib/jobs-view";
import { isUuid } from "@/lib/machines-view";
import { orgPageAny, safe } from "@/lib/org-page";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("maintenance.details") };
}

export default async function MaintenanceRecordPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const { membership, supabase, can } = await orgPageAny(slug, [
    "maintenance:view",
    "maintenance:log",
  ]);
  const { locale, t } = await getTranslator();
  const orgId = membership.organizationId;
  const r = await getMaintenance(supabase, orgId, id);
  if (!r) notFound();
  const machines = (await safe(listMachines(supabase, orgId, { includeRetired: true }))) ?? [];
  const isManager = can("maintenance:view");

  const rows: [string, string][] = [
    [t("maintenance.field.machine"), machineName(r.machineId, machines, t)],
    [t("maintenance.field.kind"), t(maintenanceKindLabelKey(r.kind))],
    [t("maintenance.field.reportedOn"), formatDateIN(r.reportedOn, locale)],
    ...(r.fixedOn
      ? ([[t("maintenance.field.fixedOn"), formatDateIN(r.fixedOn, locale)]] as [string, string][])
      : []),
    ...(isManager
      ? ([
          [
            t("maintenance.field.cost"),
            r.costPaise !== null ? formatINR(r.costPaise, locale) : t("common.notSet"),
          ],
          [t("maintenance.field.vendor"), r.vendor ?? t("common.notSet")],
        ] as [string, string][])
      : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/maintenance`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("maintenance.back")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {machineName(r.machineId, machines, t)}
            </h1>
            <span
              data-testid="maintenance-status"
              className={`mt-2 inline-flex rounded-full px-3 py-1 text-sm font-semibold ${r.status === "open" ? "bg-warning-tint text-ink" : "bg-success-tint text-success"}`}
            >
              {t(maintenanceStatusLabelKey(r.status))}
            </span>
            {r.voidedAt ? (
              <p className="mt-2 font-semibold text-danger">{t("entry.voided")}</p>
            ) : null}
          </div>
          {isManager && !r.voidedAt ? (
            <Link
              href={`/o/${slug}/maintenance/${r.id}/edit`}
              className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
            >
              {t("maintenance.edit")}
            </Link>
          ) : null}
        </div>
      </div>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <p className="whitespace-pre-line text-ink">{r.description}</p>
        <dl className="mt-3 divide-y divide-line border-t border-line text-[15px]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="text-right font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      {isManager && !r.voidedAt ? (
        <div>
          <VoidButton locale={locale} orgId={orgId} slug={slug} kind="maintenance" id={r.id} />
        </div>
      ) : null}
    </div>
  );
}
