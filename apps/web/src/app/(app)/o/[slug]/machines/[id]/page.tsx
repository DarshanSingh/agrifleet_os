import { getMachine } from "@agrifleet/db";
import { formatDateIN, hasPermission, statusLabelKey } from "@agrifleet/domain";
import { CostCard } from "@/components/costs/cost-card";
import { loadCostSummary } from "@/lib/cost-summary";
import { periodRange } from "@/lib/period";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { getTranslator } from "@/lib/i18n-server";
import { categoryLabel, isUuid, rateLabel } from "@/lib/machines-view";
import { listCatalog, machinesContext, safe } from "../data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("machines.details") };
}

export default async function MachinePage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  if (!isUuid(id)) notFound();
  const { membership, supabase, canManage } = await machinesContext(slug);
  const { locale, t } = await getTranslator();

  const [machine, catalog] = await Promise.all([
    getMachine(supabase, membership.organizationId, id),
    safe(listCatalog(supabase, membership.organizationId)),
  ]);
  if (!machine) notFound();
  const can = (p: Parameters<typeof hasPermission>[1]) => hasPermission(membership.role, p);
  const costs = await loadCostSummary(
    supabase,
    membership.organizationId,
    { ...periodRange("thisMonth"), machineId: machine.id },
    can,
  ).catch(() => null);
  const quick = [
    can("jobs:create") ? { href: `/o/${slug}/jobs/new`, label: t("jobs.log") } : null,
    can("fuel:log")
      ? { href: `/o/${slug}/fuel/new?machine=${machine.id}`, label: t("fuel.add") }
      : null,
    can("maintenance:log")
      ? {
          href: `/o/${slug}/maintenance/new?machine=${machine.id}`,
          label: can("maintenance:view") ? t("maintenance.add") : t("maintenance.report"),
        }
      : null,
    can("finance:manage")
      ? { href: `/o/${slug}/finance/new?machine=${machine.id}`, label: t("expenses.add") }
      : null,
  ].filter((q): q is { href: string; label: string } => q !== null);

  const rows: [string, string][] = [
    [
      t("machines.field.category"),
      catalog
        ? categoryLabel(
            catalog.categories.find((c) => c.id === machine.categoryId),
            t,
          )
        : "—",
    ],
    [t("machines.field.status"), t(statusLabelKey(machine.status))],
    [t("machines.field.unit"), catalog ? rateLabel(machine, catalog.units, t, locale) : "—"],
    [t("machines.field.registration"), machine.registrationNo ?? t("common.notSet")],
    [t("machines.field.makeModel"), machine.makeModel ?? t("common.notSet")],
    [
      t("machines.field.year"),
      machine.yearOfPurchase ? String(machine.yearOfPurchase) : t("common.notSet"),
    ],
    [t("dashboard.org.created"), formatDateIN(machine.createdAt, locale)],
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Link
          href={`/o/${slug}/machines`}
          className="text-sm font-semibold text-brand-dark underline"
        >
          ← {t("machines.back")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-ink">{machine.name}</h1>
          {canManage ? (
            <Link
              href={`/o/${slug}/machines/${machine.id}/edit`}
              className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-brand-dark px-5 font-semibold text-on-brand hover:bg-brand-darker"
            >
              {t("machines.edit")}
            </Link>
          ) : null}
        </div>
      </div>

      {catalog === null ? <Alert tone="danger">{t("errors.unknown")}</Alert> : null}

      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 className="font-semibold text-ink">{t("machines.details")}</h2>
        <dl className="mt-3 divide-y divide-line text-[15px]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="text-right font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {machine.notes ? (
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-sm font-semibold text-ink-muted">{t("machines.field.notes")}</p>
            <p className="mt-1 whitespace-pre-line text-ink">{machine.notes}</p>
          </div>
        ) : null}
      </section>

      {quick.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <Link
              key={q.href}
              href={q.href}
              className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 font-semibold text-ink hover:bg-canvas"
            >
              + {q.label}
            </Link>
          ))}
        </div>
      ) : null}

      {costs?.any ? (
        <CostCard
          t={t}
          locale={locale}
          title={t("machines.costs.title")}
          summary={costs.summary}
          show={costs.show}
          testId="machine-costs"
        />
      ) : null}

      {!canManage ? <p className="text-sm text-ink-muted">{t("machines.readOnly")}</p> : null}
    </div>
  );
}
